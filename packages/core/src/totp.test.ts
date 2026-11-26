import { describe, expect, it } from 'vitest';
import { base32Encode } from './encoding';
import { TotpError, parseTotp, totpCode, totpRemaining } from './totp';

const ascii = (s: string) => new TextEncoder().encode(s);
// RFC 6238 Appendix B test vectors (8 digits, 30 s period).
const vectors: [number, string, string, string][] = [
  [59, '94287082', '46119246', '90693936'],
  [1111111109, '07081804', '68084774', '25091201'],
  [1111111111, '14050471', '67062674', '99943326'],
  [1234567890, '89005924', '91819424', '93441116'],
  [2000000000, '69279037', '90698825', '38618901'],
  [20000000000, '65353130', '77737706', '47863826'],
];

describe('totp', () => {
  it('matches the RFC 6238 vectors for SHA1, SHA256 and SHA512', async () => {
    const keys = { SHA1: ascii('12345678901234567890'), SHA256: ascii('12345678901234567890123456789012'), SHA512: ascii('1234567890123456789012345678901234567890123456789012345678901234') } as const;
    for (const [t, sha1, sha256, sha512] of vectors) {
      expect(await totpCode({ secret: keys.SHA1, algorithm: 'SHA1', digits: 8, period: 30 }, t * 1000)).toBe(sha1);
      expect(await totpCode({ secret: keys.SHA256, algorithm: 'SHA256', digits: 8, period: 30 }, t * 1000)).toBe(sha256);
      expect(await totpCode({ secret: keys.SHA512, algorithm: 'SHA512', digits: 8, period: 30 }, t * 1000)).toBe(sha512);
    }
  });

  it('parses a plain base32 secret with spaces and lowercase, defaulting to SHA1/6/30', async () => {
    const b32 = base32Encode(ascii('12345678901234567890')); // GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
    const p = parseTotp(` ${b32.toLowerCase().replace(/(.{4})/g, '$1 ')} `);
    expect(p).toMatchObject({ algorithm: 'SHA1', digits: 6, period: 30 });
    expect(await totpCode(p, 59_000)).toBe('287082');
  });

  it('parses otpauth URIs', () => {
    const p = parseTotp('otpauth://totp/ACME%20Co:alice@example.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=ACME%20Co&algorithm=SHA256&digits=8&period=60');
    expect(p).toMatchObject({ algorithm: 'SHA256', digits: 8, period: 60, issuer: 'ACME Co', account: 'alice@example.com' });
  });

  it('rejects invalid input', () => {
    for (const bad of ['', 'not base32!!', 'otpauth://hotp/x?secret=GEZDGNBV', 'otpauth://totp/x?issuer=a', 'otpauth://totp/x?secret=GEZDGNBVGY3TQOJQ&digits=7', 'otpauth://totp/x?secret=GEZDGNBVGY3TQOJQ&algorithm=MD5', 'otpauth://totp/bad%E0label?secret=GEZDGNBVGY3TQOJQ', 'AAAA'])
      expect(() => parseTotp(bad), bad).toThrow(TotpError);
  });

  it('reports seconds remaining in the period', () => {
    const p = parseTotp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(totpRemaining(p, 59_000)).toBe(1);
    expect(totpRemaining(p, 60_000)).toBe(30);
  });
});
