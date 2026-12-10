// Google Authenticator's "Transfer accounts" QR codes: otpauth-migration://offline?data=<base64 protobuf>.
//   MigrationPayload { repeated OtpParameters otp_parameters = 1; int32 version = 2; int32 batch_size = 3; int32 batch_index = 4; int32 batch_id = 5; }
//   OtpParameters { bytes secret = 1; string name = 2; string issuer = 3; Algorithm algorithm = 4; DigitCount digits = 5; OtpType type = 6; int64 counter = 7; }
//   Algorithm: 1 SHA1, 2 SHA256, 3 SHA512 (4 MD5 is refused). DigitCount: 1 six, 2 eight. OtpType: 1 HOTP, 2 TOTP.
import { base32Encode } from './encoding';
import type { ImportedLogin, ParsedImport } from './importers';

export class GoogleMigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoogleMigrationError';
  }
}

export type GoogleAccount = { issuer: string; account: string; uri: string };
export type GoogleMigration = { accounts: GoogleAccount[]; skippedHotp: number; batch: { index: number; size: number } };

type Fields = Map<number, (number | Uint8Array)[]>;

/** Reads one protobuf message: varints and length-delimited fields only, which is all this format uses. */
function readMessage(bytes: Uint8Array): Fields {
  const out: Fields = new Map();
  let i = 0;
  const varint = () => {
    let n = 0;
    let mul = 1;
    for (let shift = 0; shift < 64; shift += 7) {
      if (i >= bytes.length) throw new GoogleMigrationError('truncated');
      const b = bytes[i++]!;
      n += (b & 0x7f) * mul;
      mul *= 128;
      if (!(b & 0x80)) return n;
    }
    throw new GoogleMigrationError('bad varint');
  };
  while (i < bytes.length) {
    const key = varint();
    const no = Math.floor(key / 8);
    const wire = key & 7;
    let value: number | Uint8Array;
    if (wire === 0) value = varint();
    else if (wire === 2) {
      const len = varint();
      if (i + len > bytes.length) throw new GoogleMigrationError('truncated');
      value = bytes.subarray(i, i + len);
      i += len;
    } else throw new GoogleMigrationError('unsupported wire type');
    out.set(no, [...(out.get(no) ?? []), value]);
  }
  return out;
}

const num = (f: Fields, no: number, fallback = 0) => {
  const v = f.get(no)?.[0];
  return typeof v === 'number' ? v : fallback;
};
const bytesOf = (f: Fields, no: number) => {
  const v = f.get(no)?.[0];
  return v instanceof Uint8Array ? v : new Uint8Array();
};
const text = (f: Fields, no: number) => new TextDecoder().decode(bytesOf(f, no)).trim();

const ALGORITHMS: Record<number, string> = { 0: 'SHA1', 1: 'SHA1', 2: 'SHA256', 3: 'SHA512' };

/** The keys in one transfer QR code. Counter-based (HOTP) keys are counted, not returned. */
export function parseGoogleMigration(input: string): GoogleMigration {
  let data: string | null;
  try {
    const u = new URL(input.trim());
    if (u.protocol !== 'otpauth-migration:') throw new Error();
    data = u.searchParams.get('data');
  } catch {
    throw new GoogleMigrationError('not a transfer code');
  }
  if (!data) throw new GoogleMigrationError('no data');
  let raw: Uint8Array;
  try {
    raw = Uint8Array.from(atob(data.replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, '')), (c) => c.charCodeAt(0));
  } catch {
    throw new GoogleMigrationError('bad base64');
  }
  const top = readMessage(raw);
  const accounts: GoogleAccount[] = [];
  let skippedHotp = 0;
  for (const p of top.get(1) ?? []) {
    if (!(p instanceof Uint8Array)) throw new GoogleMigrationError('bad entry');
    const f = readMessage(p);
    const secret = bytesOf(f, 1);
    if (secret.length < 10) throw new GoogleMigrationError('bad secret');
    if (num(f, 6, 2) === 1) {
      skippedHotp++;
      continue;
    }
    const algorithm = ALGORITHMS[num(f, 4)];
    if (!algorithm) throw new GoogleMigrationError('unsupported algorithm');
    const digits = num(f, 5) === 2 ? 8 : 6;
    const name = text(f, 2);
    const colon = name.indexOf(':');
    const issuer = text(f, 3) || (colon > 0 ? name.slice(0, colon).trim() : '');
    const account = colon > 0 && (!text(f, 3) || name.slice(0, colon).trim() === issuer) ? name.slice(colon + 1).trim() : name;
    const label = encodeURIComponent(issuer ? `${issuer}:${account}` : account);
    const params = new URLSearchParams({ secret: base32Encode(secret), algorithm, digits: String(digits), period: '30' });
    if (issuer) params.set('issuer', issuer);
    accounts.push({ issuer, account, uri: `otpauth://totp/${label}?${params.toString()}` });
  }
  if (!accounts.length && !skippedHotp) throw new GoogleMigrationError('empty');
  return { accounts, skippedHotp, batch: { index: num(top, 4), size: Math.max(1, num(top, 3, 1)) } };
}

/**
 * One import from one or more transfer QR codes (Google Authenticator splits many accounts over
 * several). Each key becomes a login holding only that 2FA key; the same key scanned twice counts once.
 */
export function googleMigrationToImport(uris: string[]): ParsedImport {
  const logins: ImportedLogin[] = [];
  const skipped: ParsedImport['skipped'] = [];
  const seen = new Set<string>();
  let row = 0;
  const codes = new Set<string>();
  for (const u of uris) {
    if (codes.has(u.trim())) continue;
    codes.add(u.trim());
    const m = parseGoogleMigration(u);
    for (const a of m.accounts) {
      row++;
      if (seen.has(a.uri)) continue;
      seen.add(a.uri);
      logins.push({ name: a.issuer || a.account, url: '', username: a.issuer ? a.account : '', password: '', notes: '', favorite: false, categoryName: null, totp: a.uri });
    }
    for (let i = 0; i < m.skippedHotp; i++) skipped.push({ row: ++row, reason: 'unsupported' });
  }
  return { source: 'google-authenticator', logins, categories: [], skipped };
}
