import {
  type Account,
  type CardData,
  type CategoryData,
  CARD_BRAND_NAMES,
  cardBrand,
  expiryText,
  isArchived,
  isCard,
  ApiClient,
  ApiError,
  type LoginData,
  VaultStore,
  WrongPasswordError,
  b64urlDecode,
  DEFAULT_GENERATOR,
  type GeneratorOptions,
  generate,
  parseTotp,
  withPasswordChange,
  totpCode,
  totpRemaining,
  b64urlEncode,
  getSettings,
  clampGeneratorOptions,
  normalizeGenerator,
  saveGeneratorOptions,
  isCategory,
  isLogin,
  matchLogin,
  matchingLogins,
  type KdfParams,
  rekeyFromVaultKey,
  unlockVault,
} from '@my-password/core';
import { DEFAULT_LOCK_MINUTES, type ItemSummary, KEEP_FROM_MINUTES, LOCK_CHOICES, type ListResult, type LoginForm, RpcError, type StateInfo } from '../shared/messages';
import { getToken } from './auth';
import { getLocal, getSession, removeLocal, removeSession, setLocal, setSession } from './storage';


let store: VaultStore | null = null;

/** This device's idle timeout. The web vault has its own (the vault's `autoLockMinutes` setting). */
export async function lockMinutes(): Promise<number> {
  const { lockMinutes: m } = await getLocal('lockMinutes');
  return (LOCK_CHOICES as readonly number[]).includes(m as number) ? (m as number) : DEFAULT_LOCK_MINUTES;
}

/**
 * The vault key and the time of the last use, or nothing while locked. Session storage is the working
 * copy; after a browser restart it is refilled from the copy kept on disk, unless that one timed out.
 */
async function readKey(now = Date.now()): Promise<{ vaultKey?: string; lastActivity?: number }> {
  const session = await getSession('vaultKey', 'lastActivity');
  if (session.vaultKey) return session;
  const { kept } = await getLocal('kept');
  if (!kept) return {};
  const minutes = await lockMinutes();
  if (minutes < KEEP_FROM_MINUTES || now - kept.lastActivity > minutes * 60_000) {
    await removeLocal('kept');
    return {};
  }
  await setSession(kept);
  return kept;
}

/** Stores the key and the time of this use; on disk too when the timeout asks for it. */
async function writeKey(vaultKey: string, lastActivity = Date.now()): Promise<void> {
  await setSession({ vaultKey, lastActivity });
  if ((await lockMinutes()) >= KEEP_FROM_MINUTES) await setLocal({ kept: { vaultKey, lastActivity } });
  else await removeLocal('kept');
}

const forgetKey = async () => {
  await removeSession('vaultKey', 'pendingTotp', 'scanOutcome');
  await removeLocal('kept');
};

export async function setLockMinutes(minutes: unknown): Promise<void> {
  if (!(LOCK_CHOICES as readonly unknown[]).includes(minutes)) throw new RpcError('bad_request');
  await setLocal({ lockMinutes: minutes as number });
  const { vaultKey, lastActivity } = await getSession('vaultKey', 'lastActivity');
  if (vaultKey) await writeKey(vaultKey, lastActivity);
  await checkAutoLock();
}

const listeners = new Set<() => void>();
/** Called after the vault unlocks, locks, loses its session or its items change (badge, open frames). */
export function onVaultChange(fn: () => void): void {
  listeners.add(fn);
}
const changed = () => listeners.forEach((fn) => fn());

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
  await forgetKey();
  changed();
}

export async function getState(): Promise<StateInfo> {
  const { serverUrl, config, tokens, account } = await getLocal('serverUrl', 'config', 'tokens', 'account');
  const base = { serverUrl: serverUrl ?? null, webUrl: config?.webUrl || null, email: tokens?.email || null, offline: false, lockMinutes: await lockMinutes(), recoveryTotp: !!account?.recoveryTotp };
  if (!serverUrl || !config) return { ...base, status: 'noServer' };
  if (!tokens) return { ...base, status: 'signedOut' };
  let acct: Account | undefined = account;
  try {
    acct = await (await api()).getAccount();
    if (account && account.id !== acct.id) await removeLocal('snapshot');
    await setLocal({ account: acct });
    base.recoveryTotp = !!acct.recoveryTotp;
  } catch (e) {
    if (isAuthGone(e)) {
      await expire();
      return { ...base, email: null, status: 'signedOut' };
    }
    if (!isOffline(e)) throw e;
    base.offline = true;
  }
  if (acct && !acct.initialized) return { ...base, status: 'needsSetup' };
  await checkAutoLock();
  const { vaultKey } = await readKey();
  return { ...base, status: vaultKey ? 'unlocked' : 'locked' };
}

export async function neverSaveHash(accountId: string, domain: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${accountId}:${domain}`));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

let persisting: Promise<void> = Promise.resolve();

/** Queues a write of the ciphertext snapshot and never-save hashes. */
function persist(s: VaultStore | null = store): Promise<void> {
  persisting = persisting.then(() => writeSnapshot(s)).catch(() => {});
  return persisting;
}

/** Waits for queued snapshot writes (e.g. before reading them while locked). */
export const flushPersist = () => persisting;

async function writeSnapshot(s: VaultStore | null) {
  if (!s) return;
  const { account } = await getLocal('account');
  const hashes = account ? await Promise.all(getSettings(s.items()).data.neverSave.map((d) => neverSaveHash(account.id, d))) : [];
  await setLocal({ snapshot: s.snapshot(), neverSaveHashes: hashes });
}

/** Storage-only status for content-script decisions (no network). */
export async function localStatus(): Promise<'noServer' | 'signedOut' | 'locked' | 'unlocked'> {
  const { serverUrl, tokens } = await getLocal('serverUrl', 'tokens');
  if (!serverUrl) return 'noServer';
  if (!tokens) return 'signedOut';
  const { vaultKey } = await readKey();
  return vaultKey ? 'unlocked' : 'locked';
}

/** The decrypted store, rebuilt from the cached snapshot after a service worker restart.
 * Every use re-checks that the vault is still unlocked and not idle past its timeout. */
export async function getStore(): Promise<VaultStore> {
  const { vaultKey, lastActivity } = await readKey();
  if (!vaultKey) {
    store = null;
    throw new RpcError('locked');
  }
  if (Date.now() - (lastActivity ?? 0) > (await lockMinutes()) * 60_000) {
    await lock();
    throw new RpcError('locked');
  }
  if (!store) {
    const { account, snapshot } = await getLocal('account', 'snapshot');
    if (!account) throw new RpcError('locked');
    const s = new VaultStore(await api(), account.id, b64urlDecode(vaultKey));
    if (snapshot) await s.loadSnapshot(snapshot);
    s.subscribe(() => {
      void persist(s); // this store, even if the vault locks meanwhile
      if (store === s) changed();
    });
    store = s;
  }
  return store;
}

/** Syncs; returns false when offline instead of failing. */
export async function syncStore(): Promise<boolean> {
  const s = await getStore();
  try {
    await s.sync();
    await setSession({ lastSync: Date.now() });
    return true;
  } catch (e) {
    if (isOffline(e)) return false;
    if (isAuthGone(e)) await expire();
    throw e;
  }
}

export const SYNC_INTERVAL_MS = 5 * 60_000;

/** Background sync while unlocked (spec: every 5 minutes); not user activity. */
export async function syncIfDue(now = Date.now()): Promise<boolean> {
  const { vaultKey } = await readKey();
  const { lastSync } = await getSession('lastSync');
  if (!vaultKey || now - (lastSync ?? 0) < SYNC_INTERVAL_MS) return false;
  const ok = await syncStore().catch(() => false);
  if (ok) await setSession({ lastSync: now });
  return ok;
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
  await writeKey(b64urlEncode(key));
  await getStore();
  await persist();
  if (!offline) offline = !(await syncStore().catch(() => false));
  changed();
  return { offline };
}

/** As on the web (apps/web/src/screens/Setup.tsx). */
export const MIN_MASTER_LENGTH = 12;

/**
 * Forgot the master password: this device still holds the vault key, so it sets a new one after a
 * code from the recovery authenticator (docs/superpowers/specs/2026-12-08-device-recovery-totp-design.md).
 * The vault key never leaves the service worker; the recovery key keeps working. `kdf` is for tests.
 */
export async function resetMasterPassword(code: unknown, password: unknown, kdf?: Partial<Omit<KdfParams, 'salt'>>): Promise<void> {
  const { vaultKey } = await readKey();
  if (!vaultKey) throw new RpcError('locked');
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new RpcError('invalid_code');
  if (typeof password !== 'string' || password.length < MIN_MASTER_LENGTH) throw new RpcError('password_too_short');
  const client = await api();
  try {
    const account = await client.getAccount();
    if (!account.recoveryTotp) throw new RpcError('totp_not_enabled');
    const req = await rekeyFromVaultKey(account, b64urlDecode(vaultKey), password, kdf);
    await setLocal({ account: await client.changeKeysWithDevice({ ...req, code }) });
  } catch (e) {
    if (isAuthGone(e)) {
      await expire();
      throw new RpcError('session_expired');
    }
    if (isOffline(e)) throw new RpcError('offline');
    if (e instanceof ApiError && ['invalid_code', 'totp_locked', 'totp_not_enabled'].includes(e.code)) throw new RpcError(e.code);
    throw e;
  }
  await touch();
  changed();
}

export async function lock(): Promise<void> {
  store = null;
  await forgetKey();
  await flushPersist();
  changed();
}

/** Records activity, but never revives a session that already timed out. */
export async function touch(): Promise<void> {
  try {
    await getStore();
  } catch {
    return;
  }
  const { vaultKey } = await getSession('vaultKey');
  if (vaultKey) await writeKey(vaultKey);
}

/** Locks when idle for longer than this device's timeout. */
export async function checkAutoLock(now = Date.now()): Promise<void> {
  const { vaultKey, lastActivity } = await readKey(now);
  if (vaultKey && now - (lastActivity ?? 0) > (await lockMinutes()) * 60_000) await lock();
}

const summary = (id: string, d: LoginData, insecure = false): ItemSummary => ({
  id, kind: 'login', name: d.name, username: d.username, url: d.urls[0]?.url ?? '', categoryId: d.categoryId, favorite: d.favorite, insecure, hasTotp: !!d.totp,
});

/** "Visa" for a known number prefix, otherwise "". */
export const brandName = (number: string) => {
  const b = cardBrand(number);
  return b ? CARD_BRAND_NAMES[b] : '';
};

/** A card as a list row: its name, brand, last four digits, holder and expiry. Never the number or the security code. */
const cardSummary = (id: string, d: CardData): ItemSummary => ({
  id, kind: 'card', name: d.name, username: '', url: '', categoryId: d.categoryId, favorite: d.favorite === true, insecure: false, hasTotp: false,
  card: { brand: brandName(d.number), last4: String(d.number ?? '').slice(-4), cardholder: String(d.cardholder ?? ''), expiry: expiryText(d), hasCvv: !!d.cvv },
});

/** A live item the extension may show or fill: not in the trash, not archived. */
const usable = <T extends { deletedAt: string | null; data: Parameters<typeof isArchived>[0] }>(it: T | undefined): it is T => !!it && !it.deletedAt && !isArchived(it.data);

const RECENT_MAX = 20;

/** Remembers that a login was just used (copied or filled), for the popup's "Recent" tab. */
export async function markUsed(id: string): Promise<void> {
  const { recent = [] } = await getLocal('recent');
  await setLocal({ recent: [id, ...recent.filter((x) => x !== id)].slice(0, RECENT_MAX) });
}

/** Current 2FA code of a login, and how long it stays valid. `peek`: shown, not used — "Recent" is left alone. */
export async function totpFor(id: string, opts: { peek?: boolean } = {}): Promise<{ code: string; remaining: number; period: number }> {
  const it = (await getStore()).get(id);
  if (!usable(it) || !isLogin(it.data) || !it.data.totp) throw new RpcError('not_found');
  const p = parseTotp(it.data.totp);
  const now = Date.now();
  if (!opts.peek) await markUsed(id);
  return { code: await totpCode(p, now), remaining: totpRemaining(p, now), period: p.period };
}

export async function list(pageUrl: string | null): Promise<ListResult> {
  const s = await getStore();
  const items = s.items();
  // Logins that can be filled straight away come first, so the pre-selected one never needs the http confirmation.
  const current = pageUrl
    ? matchingLogins(items, pageUrl)
        .map((m) => summary(m.item.id, m.item.data, m.insecure))
        .sort((a, b) => Number(a.insecure) - Number(b.insecure))
    : [];
  // Archived items are kept in the vault but never shown or offered here.
  const all = items
    .filter((i) => usable(i) && (isLogin(i.data) || isCard(i.data)))
    .map((i) => (isCard(i.data) ? cardSummary(i.id, i.data) : summary(i.id, i.data as LoginData)))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const categories = items
    .filter((i) => !i.deletedAt && isCategory(i.data))
    .map((i) => ({ id: i.id, name: (i.data as CategoryData).name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const live = new Set(all.map((i) => i.id));
  const { recent = [] } = await getLocal('recent');
  return { pageUrl, current, all, categories, recent: recent.filter((id) => live.has(id)) };
}

export async function getLogin(id: string): Promise<LoginForm> {
  const it = (await getStore()).get(id);
  if (!it || it.deletedAt || !isLogin(it.data)) throw new RpcError('not_found');
  return { id, name: it.data.name, url: it.data.urls[0]?.url ?? '', username: it.data.username, password: it.data.password };
}

/** Quick add/edit from the popup; other fields of an existing login are kept. */
export async function saveLogin(f: LoginForm): Promise<void> {
  const s = await getStore();
  const url = f.url.trim();
  if (f.id) {
    const it = s.get(f.id);
    if (!it || it.deletedAt || !isLogin(it.data)) throw new RpcError('not_found');
    const urls = url ? [{ url, match: it.data.urls[0]?.match ?? ('domain' as const) }, ...it.data.urls.slice(1)] : it.data.urls.slice(1);
    await s.save(it.id, withPasswordChange(it.data, { ...it.data, name: f.name.trim(), urls, username: f.username, password: f.password }), it.revision);
  } else {
    await s.save(null, {
      kind: 'login', name: f.name.trim(), urls: url ? [{ url, match: 'domain' }] : [], username: f.username, password: f.password,
      notes: '', categoryId: null, favorite: false, passwordUpdatedAt: new Date().toISOString(),
    });
  }
}

/** Fills a login into the page the user was last on (popup "fill" button). */
export async function fillTab(id: string, tab: { id: number; url: string } | undefined): Promise<void> {
  if (!tab) throw new RpcError('no_page');
  const it = (await getStore()).get(id);
  if (!usable(it) || !isLogin(it.data)) throw new RpcError('not_found');
  // The cached tab may have navigated since: match the page it shows now.
  const live = await chrome.tabs.get(tab.id).catch(() => null);
  if (!live?.url) throw new RpcError('no_page');
  const m = matchLogin(it.data, live.url);
  if (!m.matches) throw new RpcError('not_for_this_page');
  if (m.insecure) throw new RpcError('insecure_page'); // the in-page menu asks for confirmation instead
  await chrome.tabs.sendMessage(tab.id, { type: 'fill', username: it.data.username, password: it.data.password }, { frameId: 0 });
  await markUsed(id);
}

/** The generator settings of the vault, or the defaults while it is locked. */
export async function generatorOptions(): Promise<GeneratorOptions> {
  const s = await getStore().catch(() => null);
  return s ? getSettings(s.items()).data.generator : DEFAULT_GENERATOR;
}

/** Stores the generator settings in the vault's settings item: the one copy every surface reads. */
export async function setGeneratorOptions(options: unknown): Promise<GeneratorOptions> {
  const o = clampGeneratorOptions(normalizeGenerator(options));
  await saveGeneratorOptions(await getStore(), o);
  return o;
}

/** Puts a password generated in the popup into the page the user was last on (its new-password fields). */
export async function fillGenerated(password: string, tab: { id: number; url: string } | undefined): Promise<void> {
  if (!tab || typeof password !== 'string' || !password) throw new RpcError('no_page');
  const live = await chrome.tabs.get(tab.id).catch(() => null);
  if (!live?.url || !/^https?:/.test(live.url)) throw new RpcError('no_page');
  const res = (await chrome.tabs.sendMessage(tab.id, { type: 'fillGenerated', password, anyForm: true }, { frameId: 0 }).catch(() => undefined)) as { filled?: boolean } | undefined;
  if (!res?.filled) throw new RpcError('no_password_field');
}

export async function generatePassword(): Promise<string> {
  return generate(await generatorOptions());
}

export async function reveal(id: string): Promise<{ username: string; password: string }> {
  const it = (await getStore()).get(id);
  if (!usable(it) || !isLogin(it.data)) throw new RpcError('not_found');
  await markUsed(id);
  return { username: it.data.username, password: it.data.password };
}

/** The secrets of a card, for the popup to copy or show on request. */
export async function revealCard(id: string): Promise<{ number: string; cvv: string }> {
  const it = (await getStore()).get(id);
  if (!usable(it) || !isCard(it.data)) throw new RpcError('not_found');
  await markUsed(id);
  return { number: String(it.data.number ?? ''), cvv: String(it.data.cvv ?? '') };
}
