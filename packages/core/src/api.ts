import type { Account, ChangeKeysRequest, SetupRequest } from './vault';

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

  constructor(baseUrl: string, private getToken: GetToken, private fetchImpl: typeof fetch = (...a) => fetch(...a)) {
    this.base = baseUrl.replace(/\/+$/, '');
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
  sync = (since: number) => this.request<SyncResponse>('GET', `/sync?since=${since}`);
  putItem = (id: string, data: string, baseRevision: number) =>
    this.request<RemoteItem>('PUT', `/items/${encodeURIComponent(id)}`, { data, baseRevision });
  deleteItem = (id: string, purge = false) =>
    this.request<RemoteItem>('DELETE', `/items/${encodeURIComponent(id)}${purge ? '?purge=1' : ''}`);
  restoreItem = (id: string) => this.request<RemoteItem>('POST', `/items/${encodeURIComponent(id)}/restore`);
}
