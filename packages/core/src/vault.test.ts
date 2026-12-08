import { describe, expect, it } from 'vitest';
import { deriveMasterKey, deriveProof, deriveVaultProof, generateKey, proofHash } from './crypto';
import {
  WrongPasswordError,
  type Account,
  changeMasterPassword,
  createVault,
  deleteProof,
  formatRecoveryKey,
  parseRecoveryKey,
  recoverVault,
  rekeyFromVaultKey,
  rotateRecoveryKey,
  vaultProofHash,
  unlockVault,
} from './vault';

const FAST = { memoryKiB: 1024, iterations: 1, parallelism: 1 };

function accountFrom(id: string, setup: Awaited<ReturnType<typeof createVault>>['setup']): Account {
  return { id, email: 'a@x.com', initialized: true, kdf: setup.kdf, protectedVaultKey: setup.protectedVaultKey, recoveryProtectedVaultKey: setup.recoveryProtectedVaultKey, keyRevision: 1 };
}

describe('vault keys', () => {
  it('create then unlock', async () => {
    const { setup, vaultKey } = await createVault('u1', 'correct horse 1', FAST);
    expect(await unlockVault(accountFrom('u1', setup), 'correct horse 1')).toEqual(vaultKey);
  });

  it('unlock rejects wrong password', async () => {
    const { setup } = await createVault('u1', 'correct horse 1', FAST);
    await expect(unlockVault(accountFrom('u1', setup), 'wrong')).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('wrapped key is bound to the user id', async () => {
    const { setup } = await createVault('u1', 'correct horse 1', FAST);
    await expect(unlockVault(accountFrom('u2', setup), 'correct horse 1')).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('setup proofs hash match', async () => {
    const { setup } = await createVault('u1', 'correct horse 1', FAST);
    const mk = await deriveMasterKey('correct horse 1', setup.kdf);
    expect(await proofHash(await deriveProof(mk))).toBe(setup.masterProofHash);
    expect(setup.recoveryProofHash).not.toBe(setup.masterProofHash);
    expect(setup.kdf.memoryKiB).toBe(1024);
  });

  it('default KDF uses spec parameters', async () => {
    const { setup } = await createVault('u1', 'x'.repeat(12));
    expect(setup.kdf).toMatchObject({ memoryKiB: 65536, iterations: 3, parallelism: 4 });
  });

  it('recovery key roundtrip', () => {
    const k = generateKey();
    const s = formatRecoveryKey(k);
    expect(s).toMatch(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/);
    expect(parseRecoveryKey(`  ${s.toLowerCase().replace(/-/g, ' ')} `)).toEqual(k);
    expect(() => parseRecoveryKey('AAAA')).toThrow();
  });

  it('recover with recovery key then unlock with new password', async () => {
    const { setup, vaultKey, recoveryKey } = await createVault('u1', 'old password 1', FAST);
    const acct = accountFrom('u1', setup);
    const { vaultKey: vk, request } = await recoverVault(acct, recoveryKey, 'new password 2', FAST);
    expect(vk).toEqual(vaultKey);
    const rec = await deriveProof(parseRecoveryKey(recoveryKey));
    expect(request.proof).toBe(rec);
    expect(request.keyRevision).toBe(1);
    const next = { ...acct, kdf: request.kdf, protectedVaultKey: request.protectedVaultKey };
    expect(await unlockVault(next, 'new password 2')).toEqual(vaultKey);
  });

  it('recover rejects wrong recovery key', async () => {
    const { setup } = await createVault('u1', 'old password 1', FAST);
    await expect(recoverVault(accountFrom('u1', setup), formatRecoveryKey(generateKey()), 'new password 2', FAST)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('rotateRecoveryKey makes a new working recovery key', async () => {
    const { setup, vaultKey, recoveryKey: oldKey } = await createVault('u1', 'old password 1', FAST);
    const acct = accountFrom('u1', setup);
    const r = await rotateRecoveryKey(acct, vaultKey);
    expect(r.recoveryKey).not.toBe(oldKey);
    expect(r.recoveryProofHash).toBe(await proofHash(await deriveProof(parseRecoveryKey(r.recoveryKey))));
    const next = { ...acct, recoveryProtectedVaultKey: r.recoveryProtectedVaultKey };
    expect((await recoverVault(next, r.recoveryKey, 'new password 2', FAST)).vaultKey).toEqual(vaultKey);
    await expect(recoverVault(next, oldKey, 'x'.repeat(12), FAST)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('change password keeps vault key', async () => {
    const { setup, vaultKey } = await createVault('u1', 'old password 1', FAST);
    const acct = accountFrom('u1', setup);
    const req = await changeMasterPassword(acct, 'old password 1', 'new password 2', FAST);
    expect(req.proof).toBe(await deleteProof(acct, 'old password 1'));
    const next = { ...acct, kdf: req.kdf, protectedVaultKey: req.protectedVaultKey };
    expect(await unlockVault(next, 'new password 2')).toEqual(vaultKey);
    await expect(changeMasterPassword(acct, 'bad', 'x', FAST)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('the vault-key proof is its own: not the master proof, and stable for one key', async () => {
    const { setup, vaultKey } = await createVault('u1', 'old password 1', FAST);
    const vp = await deriveVaultProof(vaultKey);
    expect(vp).toBe(await deriveVaultProof(vaultKey));
    expect(vp).not.toBe(await deriveProof(vaultKey));
    expect(await vaultProofHash(vaultKey)).toBe(await proofHash(vp));
    expect(await proofHash(vp)).not.toBe(setup.masterProofHash);
  });

  it('rekeyFromVaultKey sets a new master password from the vault key alone', async () => {
    const { setup, vaultKey, recoveryKey } = await createVault('u1', 'old password 1', FAST);
    const acct = accountFrom('u1', setup);
    const req = await rekeyFromVaultKey(acct, vaultKey, 'new password 2', FAST);
    expect(req.vaultProof).toBe(await deriveVaultProof(vaultKey));
    expect(req.keyRevision).toBe(1);
    const next = { ...acct, kdf: req.kdf, protectedVaultKey: req.protectedVaultKey };
    expect(await unlockVault(next, 'new password 2')).toEqual(vaultKey);
    await expect(unlockVault(next, 'old password 1')).rejects.toBeInstanceOf(WrongPasswordError);
    expect(req.masterProofHash).toBe(await proofHash(await deriveProof(await deriveMasterKey('new password 2', req.kdf))));
    // The recovery key is untouched and still opens the vault.
    expect((await recoverVault(next, recoveryKey, 'third password 3', FAST)).vaultKey).toEqual(vaultKey);
  });
});
