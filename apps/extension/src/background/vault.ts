import {
  type Account,
  ApiClient,
  ApiError,
  type LoginData,
  VaultStore,
  WrongPasswordError,
  b64urlDecode,
  b64urlEncode,
  getSettings,
  isLogin,
  matchingLogins,
  unlockVault,
} from '@my-password/core';
import { type ItemSummary, type ListResult, RpcError, type StateInfo } from '../shared/messages';
import { getToken } from './auth';
import { getLocal, getSession, removeLocal, removeSession, setLocal, setSession } from './storage';

export const DEFAULT_AUTO_LOCK_MINUTES = 15;

let store: VaultStore | null = null;

async function api(): Promise<ApiClient> {
  const { serverUrl } = await getLocal('serverUrl');
  if (!serverUrl) throw new RpcError('no_server');
  return new ApiClient(serverUrl, async (opts) => {
    try {
      return await getToken(opts);
    } catch (e) {
      if (e instanceof RpcError && e.code === 'offline') throw new ApiError(0, 'network', e);
      throw e;
    }
  });
}

const isOffline = (e: unknown) => e instanceof ApiError && e.status === 0;
const isAuthGone = (e: unknown) => (e instanceof ApiError && e.status === 401) || (e instanceof RpcError && (e.code === 'session_expired' || e.code === 'signed_out'));

/** Drops the session after the identity provider rejected our tokens. */
async function expire() {
  store = null;
  await removeLocal('tokens');
  await removeSession('vaultKey');
}

export async function getState(): Promise<StateInfo> {
  const { serverUrl, config, tokens, account } = await getLocal('serverUrl', 'config', 'tokens', 'account');
  const base = { serverUrl: serverUrl ?? null, webUrl: config?.webUrl || null, email: tokens?.email || null, offline: false };
  if (!serverUrl || !config) return { ...base, status: 'noServer' };
  if (!tokens) return { ...base, status: 'signedOut' };
  let acct: Account | undefined = account;
  try {
    acct = await (await api()).getAccount();
    if (account && account.id !== acct.id) await removeLocal('snapshot');
    await setLocal({ account: acct });
  } catch (e) {
    if (isAuthGone(e)) {
      await expire();
      return { ...base, email: null, status: 'signedOut' };
    }
    if (!isOffline(e)) throw e;
    base.offline = true;
  }
  if (acct && !acct.initialized) return { ...base, status: 'needsSetup' };
  const { vaultKey } = await getSession('vaultKey');
  return { ...base, status: vaultKey ? 'unlocked' : 'locked' };
}

async function persist() {
  if (store) await setLocal({ snapshot: store.snapshot() });
}

/** The decrypted store, rebuilt from the cached snapshot after a service worker restart. */
export async function getStore(): Promise<VaultStore> {
  if (store) return store;
  const { vaultKey } = await getSession('vaultKey');
  const { account, snapshot } = await getLocal('account', 'snapshot');
  if (!vaultKey || !account) throw new RpcError('locked');
  const s = new VaultStore(await api(), account.id, b64urlDecode(vaultKey));
  if (snapshot) await s.loadSnapshot(snapshot);
  s.subscribe(() => void persist());
  store = s;
  return s;
}

/** Syncs; returns false when offline instead of failing. */
export async function syncStore(): Promise<boolean> {
  const s = await getStore();
  try {
    await s.sync();
    return true;
  } catch (e) {
    if (isOffline(e)) return false;
    if (isAuthGone(e)) await expire();
    throw e;
  }
}

export async function unlock(password: string): Promise<{ offline: boolean }> {
  let { account } = await getLocal('account');
  let offline = false;
  try {
    const fresh = await (await api()).getAccount();
    if (account && account.id !== fresh.id) await removeLocal('snapshot');
    account = fresh;
    await setLocal({ account });
  } catch (e) {
    if (isAuthGone(e)) {
      await expire();
      throw new RpcError('session_expired');
    }
    if (!isOffline(e) || !account) throw isOffline(e) ? new RpcError('offline') : e;
    offline = true;
  }
  let key: Uint8Array;
  try {
    key = await unlockVault(account, password);
  } catch (e) {
    if (e instanceof WrongPasswordError) throw new RpcError('wrong_password');
    throw e;
  }
  store = null;
  await setSession({ vaultKey: b64urlEncode(key), lastActivity: Date.now() });
  await getStore();
  if (!offline) offline = !(await syncStore().catch(() => false));
  return { offline };
}

export async function lock(): Promise<void> {
  store = null;
  await removeSession('vaultKey');
}

export async function touch(): Promise<void> {
  const { vaultKey } = await getSession('vaultKey');
  if (vaultKey) await setSession({ lastActivity: Date.now() });
}

export async function autoLockMinutes(): Promise<number> {
  try {
    const s = await getStore();
    const v = (getSettings(s.items()).data as { autoLockMinutes?: unknown }).autoLockMinutes;
    return typeof v === 'number' && v >= 1 && v <= 240 ? v : DEFAULT_AUTO_LOCK_MINUTES;
  } catch {
    return DEFAULT_AUTO_LOCK_MINUTES;
  }
}

/** Locks when idle for longer than the user's auto-lock setting. */
export async function checkAutoLock(now = Date.now()): Promise<void> {
  const { vaultKey, lastActivity } = await getSession('vaultKey', 'lastActivity');
  if (!vaultKey) return;
  if (now - (lastActivity ?? 0) > (await autoLockMinutes()) * 60_000) await lock();
}

const summary = (id: string, d: LoginData, insecure = false): ItemSummary => ({
  id, name: d.name, username: d.username, url: d.urls[0]?.url ?? '', favorite: d.favorite, insecure,
});

export async function list(pageUrl: string | null): Promise<ListResult> {
  const s = await getStore();
  const items = s.items();
  const current = pageUrl ? matchingLogins(items, pageUrl).map((m) => summary(m.item.id, m.item.data, m.insecure)) : [];
  const all = items
    .filter((i) => !i.deletedAt && isLogin(i.data))
    .map((i) => summary(i.id, i.data as LoginData))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  return { pageUrl, current, all };
}

export async function reveal(id: string): Promise<{ username: string; password: string }> {
  const it = (await getStore()).get(id);
  if (!it || it.deletedAt || !isLogin(it.data)) throw new RpcError('not_found');
  return { username: it.data.username, password: it.data.password };
}
