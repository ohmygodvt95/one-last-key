import { base32Decode, buf } from './encoding';

export type TotpAlgorithm = 'SHA1' | 'SHA256' | 'SHA512';
export type TotpParams = { secret: Uint8Array; algorithm: TotpAlgorithm; digits: 6 | 8; period: number; issuer?: string; account?: string };

export class TotpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TotpError';
  }
}

function decodeSecret(s: string): Uint8Array {
  let key: Uint8Array;
  try {
    key = base32Decode(s);
  } catch {
    throw new TotpError('invalid secret');
  }
  if (key.length < 10) throw new TotpError('secret too short'); // < 80 bits is not a real TOTP key
  return key;
}

/** Accepts a base32 secret or an otpauth://totp/… URI. */
export function parseTotp(input: string): TotpParams {
  const raw = input.trim();
  if (!raw) throw new TotpError('empty');
  if (!/^otpauth:/i.test(raw)) return { secret: decodeSecret(raw), algorithm: 'SHA1', digits: 6, period: 30 };
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new TotpError('invalid uri');
  }
  if (u.host.toLowerCase() !== 'totp') throw new TotpError('only totp is supported');
  const secret = u.searchParams.get('secret');
  if (!secret) throw new TotpError('missing secret');
  const algorithm = (u.searchParams.get('algorithm') ?? 'SHA1').toUpperCase();
  if (algorithm !== 'SHA1' && algorithm !== 'SHA256' && algorithm !== 'SHA512') throw new TotpError('unsupported algorithm');
  const digits = Number(u.searchParams.get('digits') ?? 6);
  if (digits !== 6 && digits !== 8) throw new TotpError('unsupported digits');
  const period = Number(u.searchParams.get('period') ?? 30);
  if (!Number.isInteger(period) || period < 1 || period > 300) throw new TotpError('invalid period');
  let label: string;
  try {
    label = decodeURIComponent(u.pathname.replace(/^\/+/, ''));
  } catch {
    throw new TotpError('invalid label');
  }
  const [labelIssuer, account] = label.includes(':') ? [label.split(':')[0], label.slice(label.indexOf(':') + 1)] : [undefined, label];
  return { secret: decodeSecret(secret), algorithm, digits, period, issuer: u.searchParams.get('issuer') ?? labelIssuer, account: account || undefined };
}

/** RFC 6238 code for the given time (ms since epoch). */
export async function totpCode(p: TotpParams, now = Date.now()): Promise<string> {
  const counter = Math.floor(now / 1000 / p.period);
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setBigUint64(0, BigInt(counter));
  const key = await crypto.subtle.importKey('raw', buf(p.secret), { name: 'HMAC', hash: p.algorithm.replace('SHA', 'SHA-') }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const off = mac[mac.length - 1]! & 0x0f;
  const bin = ((mac[off]! & 0x7f) << 24) | (mac[off + 1]! << 16) | (mac[off + 2]! << 8) | mac[off + 3]!;
  return String(bin % 10 ** p.digits).padStart(p.digits, '0');
}

export function totpRemaining(p: TotpParams, now = Date.now()): number {
  return p.period - (Math.floor(now / 1000) % p.period);
}
