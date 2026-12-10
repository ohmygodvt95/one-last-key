import { describe, expect, it } from 'vitest';
import { GoogleMigrationError, googleMigrationToImport, parseGoogleMigration } from './googleMigration';
import { parseTotp } from './totp';

// A tiny protobuf writer for the payload Google Authenticator puts in its "Transfer accounts" QR codes.
const varint = (n: number) => {
  const out: number[] = [];
  do {
    let b = n & 0x7f;
    n = Math.floor(n / 128);
    if (n) b |= 0x80;
    out.push(b);
  } while (n);
  return out;
};
const field = (no: number, v: number | Uint8Array | string): number[] =>
  typeof v === 'number' ? [...varint((no << 3) | 0), ...varint(v)] : (() => {
    const bytes = typeof v === 'string' ? new TextEncoder().encode(v) : v;
    return [...varint((no << 3) | 2), ...varint(bytes.length), ...bytes];
  })();
type Otp = { secret: number[]; name: string; issuer?: string; algorithm?: number; digits?: number; type?: number };
const otp = (o: Otp) =>
  new Uint8Array([
    ...field(1, new Uint8Array(o.secret)),
    ...field(2, o.name),
    ...(o.issuer ? field(3, o.issuer) : []),
    ...field(4, o.algorithm ?? 1),
    ...field(5, o.digits ?? 1),
    ...field(6, o.type ?? 2),
  ]);
const payload = (otps: Otp[], batch = { size: 1, index: 0 }) =>
  new Uint8Array([...otps.flatMap((o) => field(1, otp(o))), ...field(2, 1), ...field(3, batch.size), ...field(4, batch.index), ...field(5, 7)]);
const uri = (bytes: Uint8Array) => `otpauth-migration://offline?data=${encodeURIComponent(btoa(String.fromCharCode(...bytes)))}`;

// "Hello!\xde\xad\xbe\xef" is JBSWY3DPEHPK3PXP in base32.
const HELLO = [0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x21, 0xde, 0xad, 0xbe, 0xef];

describe('Google Authenticator transfer QR codes', () => {
  it('reads every TOTP key, with issuer, account, algorithm and digits', () => {
    const r = parseGoogleMigration(
      uri(
        payload([
          { secret: HELLO, name: 'GitHub:octo@example.com', issuer: 'GitHub' },
          { secret: [...HELLO, 1, 2], name: 'bank-user', issuer: 'Bank', algorithm: 2, digits: 2 },
          { secret: HELLO, name: 'Mail:me@example.com' },
        ]),
      ),
    );
    expect(r.batch).toEqual({ index: 0, size: 1 });
    expect(r.skippedHotp).toBe(0);
    expect(r.accounts.map(({ issuer, account }) => ({ issuer, account }))).toEqual([
      { issuer: 'GitHub', account: 'octo@example.com' },
      { issuer: 'Bank', account: 'bank-user' },
      { issuer: 'Mail', account: 'me@example.com' },
    ]);
    const gh = parseTotp(r.accounts[0]!.uri);
    expect(gh).toMatchObject({ algorithm: 'SHA1', digits: 6, period: 30, issuer: 'GitHub', account: 'octo@example.com' });
    expect(r.accounts[0]!.uri).toContain('secret=JBSWY3DPEHPK3PXP');
    expect(parseTotp(r.accounts[1]!.uri)).toMatchObject({ algorithm: 'SHA256', digits: 8 });
  });

  it('skips counter-based (HOTP) keys and counts them', () => {
    const r = parseGoogleMigration(uri(payload([{ secret: HELLO, name: 'a', issuer: 'A', type: 1 }, { secret: HELLO, name: 'b', issuer: 'B' }], { size: 2, index: 1 })));
    expect(r.accounts.map((a) => a.issuer)).toEqual(['B']);
    expect(r.skippedHotp).toBe(1);
    expect(r.batch).toEqual({ index: 1, size: 2 });
  });

  it('refuses anything that is not a transfer QR code', () => {
    for (const bad of ['otpauth://totp/x?secret=JBSWY3DPEHPK3PXP', 'https://example.com', 'otpauth-migration://offline?data=', 'otpauth-migration://offline?data=%%%', uri(new Uint8Array([0x0a, 0x50, 1]))]) {
      expect(() => parseGoogleMigration(bad), bad).toThrow(GoogleMigrationError);
    }
  });

  it('turns several QR codes into one import, one login per key, without duplicates across codes', () => {
    const a = uri(payload([{ secret: HELLO, name: 'GitHub:octo', issuer: 'GitHub' }], { size: 2, index: 0 }));
    const b = uri(payload([{ secret: HELLO, name: 'GitHub:octo', issuer: 'GitHub' }, { secret: HELLO, name: 'n', issuer: 'X', type: 1 }], { size: 2, index: 1 }));
    const parsed = googleMigrationToImport([a, b, a]);
    expect(parsed.source).toBe('google-authenticator');
    expect(parsed.logins).toHaveLength(1);
    expect(parsed.logins[0]).toMatchObject({ name: 'GitHub', username: 'octo', password: '', url: '', favorite: false, categoryName: null });
    expect(parsed.logins[0]!.totp).toMatch(/^otpauth:\/\/totp\//);
    expect(parsed.skipped).toEqual([{ row: 3, reason: 'unsupported' }]); // the same QR code chosen twice is read once
  });
});
