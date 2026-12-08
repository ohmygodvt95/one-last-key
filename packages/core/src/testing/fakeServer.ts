// In-memory stand-in for the Go API (same revision/409 rules as backend/internal/api).
type Row = { id: string; data: string; revision: number; createdAt: string; updatedAt: string; deletedAt: string | null; purged: boolean };
type User = {
  account: Record<string, unknown> & { keyRevision: number };
  masterProofHash?: string;
  recoveryProofHash?: string;
  totpSecret?: string;
  totpPending?: string;
  vaultProofHash?: string;
  vaultRevision: number;
  items: Map<string, Row>;
};

export class FakeServer {
  users = new Map<string, User>();
  /** Token values the server treats as expired (→ 401). */
  expired = new Set<string>();
  calls = 0;
  /** The one authenticator code this fake accepts (the Go API checks real RFC 6238 codes). */
  totpCode = '246810';

  user(token: string): User {
    let u = this.users.get(token);
    if (!u) {
      u = { account: { id: `user-${token}`, email: `${token}@x.com`, initialized: false, kdf: null, protectedVaultKey: '', recoveryProtectedVaultKey: '', keyRevision: 0, recoveryTotp: false }, vaultRevision: 0, items: new Map() };
      this.users.set(token, u);
    }
    return u;
  }

  fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    this.calls++;
    const url = new URL(String(input));
    const token = String((init.headers as Record<string, string>)?.Authorization ?? '').replace('Bearer ', '');
    const json = (status: number, body?: unknown) =>
      new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    if (!token || this.expired.has(token)) return json(401, { error: 'unauthorized' });
    const u = this.user(token.replace(/^fresh-/, ''));
    const body = init.body ? JSON.parse(String(init.body)) : {};
    const path = url.pathname.replace('/api/v1', '');
    const method = init.method ?? 'GET';
    const now = new Date().toISOString();
    const bump = () => ++u.vaultRevision;

    if (path === '/account' && method === 'GET') return json(200, u.account);
    if (path === '/account/setup') {
      if (u.account.initialized) return json(409, { error: 'already_initialized' });
      u.account = { ...u.account, initialized: true, kdf: body.kdf, protectedVaultKey: body.protectedVaultKey, recoveryProtectedVaultKey: body.recoveryProtectedVaultKey, keyRevision: 1 };
      u.masterProofHash = body.masterProofHash;
      u.recoveryProofHash = body.recoveryProofHash;
      return json(200, u.account);
    }
    if (path === '/account/keys') {
      const { proofHash } = await import('../crypto');
      const h = await proofHash(body.proof).catch(() => '');
      if (h !== u.masterProofHash && h !== u.recoveryProofHash) return json(403, { error: 'invalid_proof' });
      if (body.keyRevision !== u.account.keyRevision) return json(409, { error: 'key_revision_mismatch' });
      u.account = { ...u.account, kdf: body.kdf, protectedVaultKey: body.protectedVaultKey, keyRevision: u.account.keyRevision + 1 };
      u.masterProofHash = body.masterProofHash;
      if (body.recoveryProtectedVaultKey) {
        u.account.recoveryProtectedVaultKey = body.recoveryProtectedVaultKey;
        u.recoveryProofHash = body.recoveryProofHash;
      }
      return json(200, u.account);
    }
    if (path.startsWith('/account/recovery-totp') || path === '/account/keys/device') {
      const { proofHash } = await import('../crypto');
      const masterOk = async () => {
        const h = await proofHash(body.proof ?? '').catch(() => '');
        return u.account.initialized && (h === u.masterProofHash || h === u.recoveryProofHash);
      };
      if (path === '/account/recovery-totp/setup') {
        if (!(await masterOk())) return json(403, { error: 'invalid_proof' });
        u.totpPending = 'FAKESECRETFAKESECRETFAKESECRET23';
        return json(200, { secret: u.totpPending, uri: `otpauth://totp/One%20Last%20Key:${String(u.account.email)}?secret=${u.totpPending}` });
      }
      if (path === '/account/recovery-totp/confirm') {
        if (!(await masterOk())) return json(403, { error: 'invalid_proof' });
        if (!u.totpPending) return json(409, { error: 'totp_not_pending' });
        if (body.code !== this.totpCode) return json(403, { error: 'invalid_code' });
        u.totpSecret = u.totpPending;
        u.totpPending = undefined;
        u.vaultProofHash = body.vaultProofHash;
        u.account = { ...u.account, recoveryTotp: true };
        return json(200, u.account);
      }
      if (path === '/account/recovery-totp' && method === 'DELETE') {
        if (!(await masterOk())) return json(403, { error: 'invalid_proof' });
        u.totpSecret = undefined;
        u.account = { ...u.account, recoveryTotp: false };
        return json(200, u.account);
      }
      if (path === '/account/keys/device') {
        if (!u.totpSecret || !u.vaultProofHash) return json(409, { error: 'totp_not_enabled' });
        if (body.code !== this.totpCode) return json(403, { error: 'invalid_code' });
        if ((await proofHash(body.vaultProof).catch(() => '')) !== u.vaultProofHash) return json(403, { error: 'invalid_proof' });
        if (body.keyRevision !== u.account.keyRevision) return json(409, { error: 'key_revision_mismatch' });
        u.account = { ...u.account, kdf: body.kdf, protectedVaultKey: body.protectedVaultKey, keyRevision: u.account.keyRevision + 1 };
        u.masterProofHash = body.masterProofHash;
        return json(200, u.account);
      }
    }
    if (path === '/account' && method === 'DELETE') {
      const { proofHash } = await import('../crypto');
      const h = await proofHash(body.proof).catch(() => '');
      if (!u.account.initialized || (h !== u.masterProofHash && h !== u.recoveryProofHash)) return json(403, { error: 'invalid_proof' });
      this.users.delete(token.replace(/^fresh-/, ''));
      return new Response(null, { status: 204 });
    }
    if (path === '/sync') {
      const since = Number(url.searchParams.get('since') ?? 0);
      const items = [...u.items.values()].filter((r) => r.revision > since).sort((a, b) => a.revision - b.revision);
      return json(200, { revision: u.vaultRevision, items });
    }
    const m = path.match(/^\/items\/([^/]+)(\/restore)?$/);
    if (m) {
      const id = m[1]!;
      const row = u.items.get(id);
      if (method === 'PUT') {
        if ((!row && body.baseRevision !== 0) || (row && (row.revision !== body.baseRevision || row.purged)))
          return json(409, row ? { error: 'conflict', item: row } : { error: 'conflict' });
        const next: Row = row
          ? { ...row, data: body.data, revision: bump(), updatedAt: now }
          : { id, data: body.data, revision: bump(), createdAt: now, updatedAt: now, deletedAt: null, purged: false };
        u.items.set(id, next);
        return json(200, next);
      }
      if (!row) return json(404, { error: 'not_found' });
      if (m[2]) {
        if (row.purged) return json(409, { error: 'purged' });
        if (row.deletedAt) u.items.set(id, { ...row, deletedAt: null, revision: bump() });
        return json(200, u.items.get(id));
      }
      if (method === 'DELETE') {
        if (url.searchParams.get('purge') === '1') {
          if (!row.deletedAt) return json(409, { error: 'not_in_trash' });
          u.items.set(id, { ...row, data: '', purged: true, revision: bump() });
        } else if (!row.deletedAt) {
          u.items.set(id, { ...row, deletedAt: now, revision: bump() });
        }
        return json(200, u.items.get(id));
      }
    }
    return json(404, { error: 'not_found' });
  };
}
