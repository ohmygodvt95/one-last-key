import { describe, expect, it } from 'vitest';
import {
  DecryptError,
  decrypt,
  deriveMasterKey,
  deriveProof,
  encrypt,
  generateKey,
  newKdfParams,
  proofHash,
} from './crypto';
import { b64urlEncode, utf8Decode, utf8Encode } from './encoding';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

describe('crypto', () => {
  it('argon2id matches known vector', async () => {
    // Reference computed with argon2-cffi (libargon2).
    const key = await deriveMasterKey('password', {
      salt: b64urlEncode(utf8Encode('somesalt')),
      memoryKiB: 65536,
      iterations: 3,
      parallelism: 4,
    });
    expect(hex(key)).toBe('661fefbd6f29bcbc8f4646abc32a9d7a4645bb5c059537f8a5587f31adbecccd');
  });

  it('newKdfParams uses spec defaults and a 16-byte salt', () => {
    const p = newKdfParams();
    expect(p).toMatchObject({ memoryKiB: 65536, iterations: 3, parallelism: 4 });
    expect(p.salt).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(newKdfParams().salt).not.toBe(p.salt);
  });

  it('roundtrip unicode', async () => {
    const k = generateKey();
    const text = 'Mật khẩu 🔐 ñ';
    const ct = await encrypt(k, utf8Encode(text), 'item:u:i');
    expect(utf8Decode(await decrypt(k, ct, 'item:u:i'))).toBe(text);
  });

  it('nonce is random', async () => {
    const k = generateKey();
    const a = await encrypt(k, utf8Encode('x'), 'aad');
    const b = await encrypt(k, utf8Encode('x'), 'aad');
    expect(a).not.toBe(b);
    expect(a.startsWith('v1.')).toBe(true);
    expect(a.split('.')[1]).toHaveLength(16); // 12 bytes base64url
  });

  it('wrong key fails', async () => {
    const ct = await encrypt(generateKey(), utf8Encode('x'), 'aad');
    await expect(decrypt(generateKey(), ct, 'aad')).rejects.toBeInstanceOf(DecryptError);
  });

  it('wrong aad fails', async () => {
    const k = generateKey();
    const ct = await encrypt(k, utf8Encode('x'), 'item:u:1');
    await expect(decrypt(k, ct, 'item:u:2')).rejects.toBeInstanceOf(DecryptError);
  });

  it('tampered ciphertext fails', async () => {
    const k = generateKey();
    const ct = await encrypt(k, utf8Encode('hello world'), 'aad');
    const [v, n, body] = ct.split('.') as [string, string, string];
    const flipped = (body[0] === 'A' ? 'B' : 'A') + body.slice(1);
    await expect(decrypt(k, `${v}.${n}.${flipped}`, 'aad')).rejects.toBeInstanceOf(DecryptError);
  });

  it('unknown version or malformed payload fails', async () => {
    const k = generateKey();
    const ct = await encrypt(k, utf8Encode('x'), 'aad');
    await expect(decrypt(k, ct.replace(/^v1/, 'v9'), 'aad')).rejects.toBeInstanceOf(DecryptError);
    await expect(decrypt(k, 'garbage', 'aad')).rejects.toBeInstanceOf(DecryptError);
  });

  it('proof matches HKDF reference and differs from key', async () => {
    const k = new Uint8Array(32).fill(1);
    const proof = await deriveProof(k);
    expect(proof).toBe('jb-x8JAe9-QY2e0MyXQhz6wrNsjw7QUWRWQm4EGMsAg');
    expect(await deriveProof(k)).toBe(proof);
    expect(proof).not.toBe(b64urlEncode(k));
    expect(await proofHash(proof)).toBe('9736beb4a174da0c425ca11d85ecd9adb3ac68b14fbd9a69fb2561edda10c89a');
  });
});
