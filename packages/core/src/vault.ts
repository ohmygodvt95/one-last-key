import { DecryptError, type KdfParams, decrypt, deriveMasterKey, deriveProof, deriveVaultProof, encrypt, generateKey, newKdfParams, proofHash } from './crypto';

export type Account = {
  id: string;
  email: string;
  initialized: boolean;
  kdf: KdfParams | null;
  protectedVaultKey: string;
  recoveryProtectedVaultKey: string;
  keyRevision: number;
  /** The recovery authenticator is on: an unlocked device may set a new master password with a code. */
  recoveryTotp?: boolean;
};

export type SetupRequest = {
  kdf: KdfParams;
  protectedVaultKey: string;
  recoveryProtectedVaultKey: string;
  masterProofHash: string;
  recoveryProofHash: string;
};

export type ChangeKeysRequest = {
  proof: string;
  keyRevision: number;
  kdf: KdfParams;
  protectedVaultKey: string;
  masterProofHash: string;
  recoveryProtectedVaultKey?: string;
  recoveryProofHash?: string;
};

/** PUT /account/keys/device: a new master password set from a device that holds the vault key. */
export type DeviceKeysRequest = {
  vaultProof: string;
  code: string;
  keyRevision: number;
  kdf: KdfParams;
  protectedVaultKey: string;
  masterProofHash: string;
};

export class WrongPasswordError extends Error {
  constructor() {
    super('wrong master password');
    this.name = 'WrongPasswordError';
  }
}

type KdfOverrides = Partial<Omit<KdfParams, 'salt'>>;

const wrapAad = (userId: string, purpose: 'master' | 'recovery') => `vaultkey:${userId}:${purpose}`;

async function wrapWithPassword(userId: string, vaultKey: Uint8Array, password: string, kdfOverrides?: KdfOverrides) {
  const kdf = newKdfParams(kdfOverrides);
  const masterKey = await deriveMasterKey(password, kdf);
  return {
    kdf,
    protectedVaultKey: await encrypt(masterKey, vaultKey, wrapAad(userId, 'master')),
    masterProofHash: await proofHash(await deriveProof(masterKey)),
  };
}

/** Creates a new vault: fresh vault key, master and recovery wraps, proofs. */
export async function createVault(userId: string, password: string, kdfOverrides?: KdfOverrides) {
  const vaultKey = generateKey();
  const recovery = generateKey();
  const master = await wrapWithPassword(userId, vaultKey, password, kdfOverrides);
  const setup: SetupRequest = {
    ...master,
    recoveryProtectedVaultKey: await encrypt(recovery, vaultKey, wrapAad(userId, 'recovery')),
    recoveryProofHash: await proofHash(await deriveProof(recovery)),
  };
  return { setup, vaultKey, recoveryKey: formatRecoveryKey(recovery) };
}

async function masterKeyFor(account: Account, password: string) {
  if (!account.kdf) throw new Error('vault not initialized');
  return deriveMasterKey(password, account.kdf);
}

async function unwrap(key: Uint8Array, payload: string, aad: string) {
  try {
    return await decrypt(key, payload, aad);
  } catch (e) {
    if (e instanceof DecryptError) throw new WrongPasswordError();
    throw e;
  }
}

export async function unlockVault(account: Account, password: string): Promise<Uint8Array> {
  const mk = await masterKeyFor(account, password);
  return unwrap(mk, account.protectedVaultKey, wrapAad(account.id, 'master'));
}

/** Builds the key-change request; verifies the old password by unwrapping. */
export async function changeMasterPassword(account: Account, oldPassword: string, newPassword: string, kdfOverrides?: KdfOverrides): Promise<ChangeKeysRequest> {
  const mk = await masterKeyFor(account, oldPassword);
  const vaultKey = await unwrap(mk, account.protectedVaultKey, wrapAad(account.id, 'master'));
  const next = await wrapWithPassword(account.id, vaultKey, newPassword, kdfOverrides);
  return { proof: await deriveProof(mk), keyRevision: account.keyRevision, ...next };
}

/** Uses the recovery key to set a new master password. */
export async function recoverVault(account: Account, recoveryKey: string, newPassword: string, kdfOverrides?: KdfOverrides) {
  let rk: Uint8Array;
  try {
    rk = parseRecoveryKey(recoveryKey);
  } catch {
    throw new WrongPasswordError();
  }
  const vaultKey = await unwrap(rk, account.recoveryProtectedVaultKey, wrapAad(account.id, 'recovery'));
  const next = await wrapWithPassword(account.id, vaultKey, newPassword, kdfOverrides);
  const request: ChangeKeysRequest = { proof: await deriveProof(rk), keyRevision: account.keyRevision, ...next };
  return { vaultKey, request };
}

/** The hash the server keeps of the vault-key proof (registered when the authenticator is turned on). */
export async function vaultProofHash(vaultKey: Uint8Array): Promise<string> {
  return proofHash(await deriveVaultProof(vaultKey));
}

/**
 * Sets a new master password with only the vault key (a device that is still unlocked). The
 * recovery wrap is not touched, so the recovery key keeps working. The caller adds the
 * authenticator code.
 */
export async function rekeyFromVaultKey(account: Account, vaultKey: Uint8Array, newPassword: string, kdfOverrides?: KdfOverrides): Promise<Omit<DeviceKeysRequest, 'code'>> {
  const next = await wrapWithPassword(account.id, vaultKey, newPassword, kdfOverrides);
  return { vaultProof: await deriveVaultProof(vaultKey), keyRevision: account.keyRevision, ...next };
}

/** Proof for destructive operations (account deletion). */
export async function deleteProof(account: Account, password: string): Promise<string> {
  const mk = await masterKeyFor(account, password);
  await unwrap(mk, account.protectedVaultKey, wrapAad(account.id, 'master'));
  return deriveProof(mk);
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** 32 bytes → 52 base32 chars (RFC 4648, no padding) in dash-separated groups of 4. */
export function formatRecoveryKey(key: Uint8Array): string {
  let bits = 0, value = 0, out = '';
  for (const byte of key) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out.match(/.{1,4}/g)!.join('-');
}

export function parseRecoveryKey(input: string): Uint8Array {
  const s = input.toUpperCase().replace(/[\s-]/g, '');
  if (s.length !== 52 || /[^A-Z2-7]/.test(s)) throw new Error('invalid recovery key');
  const out: number[] = [];
  let bits = 0, value = 0;
  for (const ch of s) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out.slice(0, 32));
}

/** A fresh recovery key wrapping the same vault key (the old one stops working once saved). */
export async function rotateRecoveryKey(account: Account, vaultKey: Uint8Array) {
  const recovery = generateKey();
  return {
    recoveryProtectedVaultKey: await encrypt(recovery, vaultKey, wrapAad(account.id, 'recovery')),
    recoveryProofHash: await proofHash(await deriveProof(recovery)),
    recoveryKey: formatRecoveryKey(recovery),
  };
}
