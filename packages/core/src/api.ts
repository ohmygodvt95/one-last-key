import type { Account, ChangeKeysRequest, DeviceKeysRequest, SetupRequest } from './vault';

export type RemoteItem = {
  id: string;
  data: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  purged: boolean;
};

export type SyncResponse = { revision: number; items: RemoteItem[] };

export type GetToken = (opts?: { forceRefresh?: boolean }) => Promise<string>;

export class ApiError extends Error {
  constructor(public status: number, public code: string, public body: unknown) {
    super(`${status} ${code}`);
    this.name = 'ApiError';
  }
}

export class ApiClient {
  private base: string;
  private sleep: (ms: number) => Promise<void>;

  constructor(
    baseUrl: string,
    private getToken: GetToken,
    private fetchImpl: typeof fetch = (...a) => fetch(...a),
    opts: { sleep?: (ms: number) => Promise<void> } = {},
  ) {
    this.base = baseUrl.replace(/\/+$/, '');
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  private async send(method: string, path: string, body: unknown, token: string): Promise<Response> {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    try {
      return await this.fetchImpl(`${this.base}/api/v1${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (e) {
      throw new ApiError(0, 'network', e);
    }
  }

  private async token(forceRefresh?: boolean): Promise<string> {
    try {
      return await this.getToken(forceRefresh ? { forceRefresh } : undefined);
    } catch (e) {
      if (e instanceof ApiError) throw e; // e.g. offline while refreshing
      // The identity session is gone (refresh token expired, signed out elsewhere).
      throw new ApiError(401, 'session_expired', e);
    }
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res = await this.send(method, path, body, await this.token());
    if (res.status === 401) res = await this.send(method, path, body, await this.token(true));
    // Rate limited (e.g. a large import): wait and retry, honouring Retry-After.
    for (let attempt = 0; res.status === 429 && attempt < 6; attempt++) {
      const after = Number(res.headers.get('Retry-After'));
      await this.sleep(Number.isFinite(after) && after > 0 ? Math.min(after, 60) * 1000 : Math.min(2000 * 2 ** attempt, 30_000));
      res = await this.send(method, path, body, await this.token());
    }
    const text = await res.text();
    let parsed: unknown = undefined;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      parsed = text;
    }
    if (!res.ok) {
      const code = (parsed as { error?: string } | undefined)?.error ?? `http_${res.status}`;
      throw new ApiError(res.status, code, parsed);
    }
    return parsed as T;
  }

  getAccount = () => this.request<Account>('GET', '/account');
  setup = (req: SetupRequest) => this.request<Account>('POST', '/account/setup', req);
  changeKeys = (req: ChangeKeysRequest) => this.request<Account>('PUT', '/account/keys', req);
  deleteAccount = (proof: string) => this.request<void>('DELETE', '/account', { proof });
  recoveryTotpSetup = (proof: string) => this.request<{ secret: string; uri: string }>('POST', '/account/recovery-totp/setup', { proof });
  recoveryTotpConfirm = (proof: string, code: string, vaultProofHash: string) =>
    this.request<Account>('POST', '/account/recovery-totp/confirm', { proof, code, vaultProofHash });
  recoveryTotpDisable = (proof: string) => this.request<Account>('DELETE', '/account/recovery-totp', { proof });
  changeKeysWithDevice = (req: DeviceKeysRequest) => this.request<Account>('PUT', '/account/keys/device', req);
  sync = (since: number) => this.request<SyncResponse>('GET', `/sync?since=${since}`);
  putItem = (id: string, data: string, baseRevision: number) =>
    this.request<RemoteItem>('PUT', `/items/${encodeURIComponent(id)}`, { data, baseRevision });
  deleteItem = (id: string, purge = false) =>
    this.request<RemoteItem>('DELETE', `/items/${encodeURIComponent(id)}${purge ? '?purge=1' : ''}`);
  restoreItem = (id: string) => this.request<RemoteItem>('POST', `/items/${encodeURIComponent(id)}/restore`);
}
