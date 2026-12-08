import { argon2id } from 'hash-wasm';
import { b64urlDecode, b64urlEncode, buf, randomBytes, toHex, utf8Encode } from './encoding';

export type KdfParams = { salt: string; memoryKiB: number; iterations: number; parallelism: number };

export const DEFAULT_KDF = { memoryKiB: 65536, iterations: 3, parallelism: 4 } as const;

export class DecryptError extends Error {
  constructor(message = 'decryption failed') {
    super(message);
    this.name = 'DecryptError';
  }
}

export function newKdfParams(overrides: Partial<Omit<KdfParams, 'salt'>> = {}): KdfParams {
  return { salt: b64urlEncode(randomBytes(16)), ...DEFAULT_KDF, ...overrides };
}

/** Argon2id(password NFC, salt) → 32-byte master key. */
export async function deriveMasterKey(password: string, p: KdfParams): Promise<Uint8Array> {
  return argon2id({
    password: utf8Encode(password.normalize('NFC')),
    salt: b64urlDecode(p.salt),
    memorySize: p.memoryKiB,
    iterations: p.iterations,
    parallelism: p.parallelism,
    hashLength: 32,
    outputType: 'binary',
  });
}

export const generateKey = (): Uint8Array => randomBytes(32);

const VERSION = 'v1';

const aesKey = (key: Uint8Array, usage: KeyUsage) =>
  crypto.subtle.importKey('raw', buf(key), { name: 'AES-GCM' }, false, [usage]);

/** AES-256-GCM with a random 12-byte nonce → "v1.<nonce>.<ciphertext+tag>". */
export async function encrypt(key: Uint8Array, plaintext: Uint8Array, aad: string): Promise<string> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: buf(iv), additionalData: buf(utf8Encode(aad)) },
    await aesKey(key, 'encrypt'),
    buf(plaintext),
  );
  return `${VERSION}.${b64urlEncode(iv)}.${b64urlEncode(new Uint8Array(ct))}`;
}

export async function decrypt(key: Uint8Array, payload: string, aad: string): Promise<Uint8Array> {
  const parts = payload.split('.');
  if (parts.length !== 3 || parts[0] !== VERSION) throw new DecryptError('unsupported format');
  let iv: Uint8Array, ct: Uint8Array;
  try {
    iv = b64urlDecode(parts[1]!);
    ct = b64urlDecode(parts[2]!);
  } catch {
    throw new DecryptError('malformed payload');
  }
  if (iv.length !== 12) throw new DecryptError('malformed payload');
  try {
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: buf(iv), additionalData: buf(utf8Encode(aad)) },
      await aesKey(key, 'decrypt'),
      buf(ct),
    );
    return new Uint8Array(pt);
  } catch {
    throw new DecryptError();
  }
}

const PROOF_INFO = 'my-password/auth-proof/v1';
const VAULT_PROOF_INFO = 'my-password/vault-proof/v1';

async function hkdfProof(key: Uint8Array, info: string): Promise<string> {
  const ikm = await crypto.subtle.importKey('raw', buf(key), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: buf(utf8Encode(info)) }, ikm, 256);
  return b64urlEncode(new Uint8Array(bits));
}

/** HKDF-SHA-256(key, empty salt, PROOF_INFO) → 32-byte proof, base64url. */
export async function deriveProof(key: Uint8Array): Promise<string> {
  return hkdfProof(key, PROOF_INFO);
}

/**
 * Proof that a device holds the vault key (an unlocked extension), for setting a new master
 * password with the recovery authenticator. Its own HKDF label, so it never doubles as a master
 * or recovery proof.
 */
export async function deriveVaultProof(vaultKey: Uint8Array): Promise<string> {
  return hkdfProof(vaultKey, VAULT_PROOF_INFO);
}

/** Hex SHA-256 of the proof bytes — the value the server stores. */
export async function proofHash(proof: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buf(b64urlDecode(proof)));
  return toHex(new Uint8Array(digest));
}
