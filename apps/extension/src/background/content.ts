import { type CardData, type CategoryData, type LoginData, type ProfileData, b64urlEncode, clampGeneratorOptions, generate, getSettings, normalizeGenerator, isArchived, isCard, isCategory, isLogin, isProfile, maskCard, matchLogin, matchingLogins, randomBytes, registrableDomain, withPasswordChange } from '@my-password/core';
import { MENU_KEYS, type MenuKey } from '../content/keys';
import { RpcError } from '../shared/messages';
import { scheduleClipboardClear } from './clipboard';
import { getLocal, getSession, setSession } from './storage';
import { brandName, flushPersist, generatorOptions, getState, getStore, list, localStatus, markUsed, neverSaveHash, setGeneratorOptions, syncIfDue, totpFor, touch, unlock } from './vault';

export const PENDING_FILL_MS = 3 * 60_000;
export const PENDING_SAVE_MS = 5 * 60_000;
const MENU_TTL_MS = 5 * 60_000;
const SAVED_NOTICE_MS = 15_000;

const key = (tabId: number, frameId: number) => `${tabId}:${frameId}`;

type Sender = chrome.runtime.MessageSender;
type ContentMsg =
  | { type: 'cs:hello' }
  /** `passwordField`: the field that opened the menu is a password field (a login form's too), so the menu offers a new password. */
  | { type: 'cs:openMenu'; mode: 'fill' | 'signup' | 'profile' | 'otp' | 'card'; passwordField?: boolean }
  | { type: 'cs:menuKey'; key: MenuKey }
  | { type: 'cs:pending' }
  | { type: 'cs:capture'; username: string; password: string }
  | { type: 'cs:pendingSave' };
type Slot = { frameId: number; token: string; slot?: 'menu' | 'bar' };
export type FrameMsg =
  | ({ type: 'frame:list' } & Slot)
  | ({ type: 'frame:fill'; id: string } & Slot)
  | ({ type: 'frame:fillProfile'; id: string } & Slot)
  | ({ type: 'frame:fillOtp'; id: string } & Slot)
  | ({ type: 'frame:fillCard'; id: string } & Slot)
  | ({ type: 'frame:close' } & Slot)
  /** `options`: what the menu's own controls say right now; without them, the settings of the vault. */
  | ({ type: 'frame:generate'; options?: unknown } & Slot)
  | ({ type: 'frame:generatorOptions' } & Slot)
  | ({ type: 'frame:setGeneratorOptions'; options: unknown } & Slot)
  /** The master password typed in the menu itself. */
  | ({ type: 'frame:unlock'; password: string } & Slot)
  /** The menu wants the keyboard (to type the master password): only the page frame can move focus into it. */
  | ({ type: 'frame:focus' } & Slot)
  | ({ type: 'frame:useGenerated'; password: string } & Slot)
  /** The menu copied its generated password: clear the clipboard in 30 s. */
  | ({ type: 'frame:copied' } & Slot)
  | ({ type: 'frame:saveInfo' } & Slot)
  | ({ type: 'frame:save'; categoryId: string | null; name?: string; username?: string } & Slot)
  | ({ type: 'frame:revealPending' } & Slot)
  | ({ type: 'frame:openUnlock' } & Slot)
  | ({ type: 'frame:dismiss'; never: boolean } & Slot);

export type SaveInfo = {
  decision: Decision['kind'];
  host: string;
  /** Name the new login will get (editable), or the name of the login being updated. */
  name: string;
  username: string;
  /** Avatar colour seed: the site, as for a saved login. */
  seed: string;
  categories: { id: string; name: string }[];
};
/** What the menu frame is told to do with a key the content script forwarded. */
export type MenuKeyMsg = { type: 'menu:key'; key: MenuKey; token: string };

const NAME_MAX = 200;
const USERNAME_MAX = 500;
type Decision = { kind: 'save' } | { kind: 'update'; id: string } | { kind: 'none' } | { kind: 'never' } | { kind: 'locked' };

/** `seed` picks the avatar colour, the same way the popup and the web vault do (the login's site). */
export type FrameItem = { id: string; name: string; username: string; insecure: boolean; seed: string };
/** `canGenerate`: the menu offers to generate a password (a sign-up form, or any password field). */
export type FrameList = { status: string; host: string; mode: 'fill' | 'signup' | 'save' | 'profile' | 'otp' | 'card'; items: FrameItem[]; canGenerate?: boolean };
/** What the content script gets to fill a card form: sent only to the document that opened the menu. */
export type CardFill = { cardholder: string; number: string; expMonth: string; expYear: string; cvv: string };

const MENU_MODES = ['signup', 'profile', 'otp', 'card'] as const;

const avatarSeed = (i: { url: string; name: string }) => registrableDomain(i.url) ?? i.name;

async function update<K extends 'frames' | 'menus' | 'pendingFill' | 'pendingSave' | 'lastFilled'>(k: K, fn: (v: NonNullable<Awaited<ReturnType<typeof getSession<K>>>[K]>) => void) {
  const cur = ((await getSession(k))[k] ?? {}) as never;
  fn(cur);
  await setSession({ [k]: cur } as never);
}

/** Messages from content scripts. The frame's URL always comes from `sender`. */
export async function handleContent(msg: ContentMsg, sender: Sender): Promise<unknown> {
  const tabId = sender.tab?.id;
  const frameId = sender.frameId ?? 0;
  const url = sender.url;
  if (tabId === undefined || !url || !/^https?:/.test(url)) throw new RpcError('bad_sender');
  // Never offer to fill or save on the web vault itself (its master password fields).
  const { config, serverUrl } = await getLocal('config', 'serverUrl');
  // Fall back to the server origin so a missing PUBLIC_WEB_URL never exposes master password fields.
  const vaultOrigin = config?.webUrl ? new URL(config.webUrl).origin : serverUrl ? new URL(serverUrl).origin : null;
  if (vaultOrigin && new URL(url).origin === vaultOrigin) {
    if (msg.type === 'cs:hello') return { frameId, disabled: true };
    throw new RpcError('disabled');
  }
  switch (msg.type) {
    case 'cs:hello':
      await update('frames', (f) => (f[key(tabId, frameId)] = url));
      return { frameId };
    case 'cs:openMenu': {
      await update('frames', (f) => (f[key(tabId, frameId)] = url));
      const token = b64urlEncode(randomBytes(16));
      const mode = (MENU_MODES as readonly string[]).includes(msg.mode) ? (msg.mode as (typeof MENU_MODES)[number]) : 'fill';
      const generate = mode === 'signup' || (mode === 'fill' && msg.passwordField === true);
      await update('menus', (m) => (m[`${tabId}:menu`] = { token, frameId, documentId: sender.documentId, mode, generate, until: Date.now() + MENU_TTL_MS }));
      return { token };
    }
    case 'cs:menuKey': {
      if (!MENU_KEYS.includes(msg.key)) throw new RpcError('bad_key');
      const { menus } = await getSession('menus');
      const m = menus?.[`${tabId}:menu`];
      // Only the document that opened the menu can drive it, and only once its frame has shown its token.
      if (!m || m.until < Date.now() || m.frameId !== frameId || (m.documentId && m.documentId !== sender.documentId)) return { delivered: false };
      if (m.uiFrameId === undefined || !m.uiDocumentId) return { delivered: false };
      // To that exact extension document: if the page pointed the iframe elsewhere, nothing arrives.
      await chrome.tabs.sendMessage(tabId, { type: 'menu:key', key: msg.key, token: m.token } satisfies MenuKeyMsg, { frameId: m.uiFrameId, documentId: m.uiDocumentId }).catch(() => {});
      return { delivered: true };
    }
    case 'cs:capture': {
      const status = await localStatus();
      if (!msg.password || (status !== 'locked' && status !== 'unlocked')) return { token: null };
      await update('frames', (f) => (f[key(tabId, frameId)] = url));
      await update('pendingSave', (p) => (p[saveKey(tabId, url)] = { url, username: String(msg.username ?? ''), password: String(msg.password), until: Date.now() + PENDING_SAVE_MS }));
      return { token: await barToken(tabId, frameId, url) };
    }
    case 'cs:pendingSave':
      await update('frames', (f) => (f[key(tabId, frameId)] = url));
      return { token: await barToken(tabId, frameId, url) };
    case 'cs:pending': {
      const { pendingFill } = await getSession('pendingFill');
      const p = pendingFill?.[String(tabId)];
      if (!p || p.until < Date.now() || p.domain !== registrableDomain(url)) return null;
      await update('pendingFill', (m) => delete m[String(tabId)]);
      const it = (await getStore().catch(() => null))?.get(p.id);
      if (!it || it.deletedAt || !isLogin(it.data) || isArchived(it.data)) return null;
      const m = matchLogin(it.data, url);
      // Never auto-fill an https login into an http page (the menu asks first; this path cannot).
      if (!m.matches || m.insecure) return null;
      return { username: it.data.username, password: it.data.password };
    }
  }
}

/** Verifies that a menu frame belongs to a menu the content script opened. */
async function menuFor(msg: FrameMsg, sender: Sender) {
  const tabId = sender.tab?.id;
  if (tabId === undefined) throw new RpcError('bad_sender');
  const { menus, frames } = await getSession('menus', 'frames');
  const slotKey = `${tabId}:${msg.slot ?? 'menu'}`;
  const m = menus?.[slotKey];
  if (!m || m.token !== msg.token || m.frameId !== msg.frameId || m.until < Date.now()) throw new RpcError('bad_menu');
  const url = frames?.[key(tabId, m.frameId)];
  if (!url) throw new RpcError('bad_menu');
  return { tabId, menu: m, url, slotKey };
}

const saveKey = (tabId: number, url: string) => `${tabId}:${registrableDomain(url) ?? new URL(url).host}`;

type Pending = { url: string; username: string; password: string };

/** What to do with the credentials pending for a tab, given the page URL. */
async function decide(tabId: number, url: string): Promise<{ decision: Decision; pending?: Pending; username?: string }> {
  const { pendingSave, lastFilled } = await getSession('pendingSave', 'lastFilled');
  const p = pendingSave?.[saveKey(tabId, url)];
  if (!p || p.until < Date.now()) return { decision: { kind: 'none' } };
  const domain = registrableDomain(p.url);
  const status = await localStatus();
  if (status !== 'locked' && status !== 'unlocked') return { decision: { kind: 'none' }, pending: p };
  const store = await getStore().catch(() => null);
  if (!store) {
    await flushPersist();
    const { account, neverSaveHashes } = await getLocal('account', 'neverSaveHashes');
    if (domain && account && neverSaveHashes?.includes(await neverSaveHash(account.id, domain))) return { decision: { kind: 'never' }, pending: p };
    return { decision: { kind: 'locked' }, pending: p };
  }
  if (domain && getSettings(store.items()).data.neverSave.includes(domain)) return { decision: { kind: 'never' }, pending: p };
  const site = matchingLogins(store.items(), p.url);
  if (!p.username) {
    // Step two of a multi-step login, or a change-password form: no username field.
    if (site.some((m) => m.item.data.password === p.password)) return { decision: { kind: 'none' }, pending: p };
    const lf = lastFilled?.[String(tabId)];
    const filled = lf && lf.until > Date.now() && lf.domain === domain ? site.find((m) => m.item.id === lf.id) : undefined;
    const target = filled ?? (site.length === 1 ? site[0] : undefined);
    if (target) return { decision: { kind: 'update', id: target.item.id }, pending: p, username: target.item.data.username };
    return { decision: { kind: 'save' }, pending: p };
  }
  const same = site.filter((m) => m.item.data.username === p.username);
  if (same.some((m) => m.item.data.password === p.password)) return { decision: { kind: 'none' }, pending: p };
  if (same[0]) return { decision: { kind: 'update', id: same[0].item.id }, pending: p };
  return { decision: { kind: 'save' }, pending: p };
}

/** Issues a token for the save bar when there is something to ask about. */
async function barToken(tabId: number, frameId: number, url: string): Promise<string | null> {
  const { decision, pending } = await decide(tabId, url);
  if (!pending) return null; // nothing for this site (it may belong to another frame's site)
  if (decision.kind === 'none' || decision.kind === 'never') {
    await update('pendingSave', (p) => delete p[saveKey(tabId, url)]);
    return null;
  }
  const token = b64urlEncode(randomBytes(16));
  // Offer at most twice (capture page + next page), then let it go.
  const k = saveKey(tabId, url);
  const shown = (pending as { shown?: number }).shown ?? 0;
  if (shown >= 2) {
    await update('pendingSave', (p) => delete p[k]);
    return null;
  }
  await update('pendingSave', (p) => p[k] && (p[k]!.shown = shown + 1));
  await update('menus', (m) => (m[`${tabId}:bar`] = { token, frameId, documentId: undefined, mode: 'save', until: Date.now() + PENDING_SAVE_MS }));
  return token;
}

/** Delivery target for a menu: its frame, and the exact document when known. */
const target = (menu: { frameId: number; documentId?: string }) => (menu.documentId ? { frameId: menu.frameId, documentId: menu.documentId } : { frameId: menu.frameId });

/** Opens the extension's own popup (to unlock or sign in); a small window where the browser cannot. */
export async function openExtension(): Promise<'popup' | 'window'> {
  try {
    await chrome.action.openPopup();
    return 'popup';
  } catch {
    await chrome.windows.create({ url: chrome.runtime.getURL('popup.html'), type: 'popup', width: 376, height: 640, focused: true });
    return 'window';
  }
}

async function closeSlot(tabId: number, slotKey: string, frameId: number, what: 'closeMenu' | 'closeBar') {
  await update('menus', (m) => delete m[slotKey]);
  await chrome.tabs.sendMessage(tabId, { type: what }, { frameId }).catch(() => {});
}

export async function handleFrame(msg: FrameMsg, sender: Sender): Promise<unknown> {
  const { tabId, menu, url, slotKey } = await menuFor(msg, sender);
  switch (msg.type) {
    case 'frame:list': {
      // Remember which extension frame holds this menu: forwarded keys go to it and nowhere else.
      await update('menus', (m) => {
        const rec = m[slotKey];
        if (rec) Object.assign(rec, { uiFrameId: sender.frameId, uiDocumentId: sender.documentId });
      });
      const host = new URL(url).host;
      const { status } = await getState();
      if (status !== 'unlocked') return { status, host, mode: menu.mode, items: [] } satisfies FrameList;
      await touch();
      await syncIfDue();
      if (menu.mode === 'profile') {
        const store = await getStore();
        const items = store
          .items()
          .filter((i) => !i.deletedAt && isProfile(i.data) && !isArchived(i.data))
          .map((i) => {
            const d = i.data as ProfileData;
            return { id: i.id, name: d.name || d.fullName, username: [d.fullName, d.email].filter(Boolean).join(' · '), insecure: false, seed: '' };
          })
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
        return { status, host, mode: menu.mode, items } satisfies FrameList;
      }
      if (menu.mode === 'card') {
        // The frame only learns the name, the brand and the last four digits.
        // Sending a card over plain http takes a second, confirming activation (`insecure`).
        const insecure = new URL(url).protocol !== 'https:';
        const items = (await getStore())
          .items()
          .filter((i) => !i.deletedAt && isCard(i.data) && !isArchived(i.data))
          .map((i) => {
            const d = i.data as CardData;
            return { id: i.id, name: d.name || d.cardholder, username: [brandName(d.number), maskCard(d.number)].filter(Boolean).join(' ') || d.cardholder, insecure, seed: '' };
          })
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
        return { status, host, mode: menu.mode, items } satisfies FrameList;
      }
      const { current } = await list(url);
      if (menu.mode === 'otp') {
        const items = current.filter((i) => i.hasTotp).map((i) => ({ id: i.id, name: i.name, username: i.username, insecure: i.insecure, seed: avatarSeed(i) }));
        return { status, host, mode: menu.mode, items } satisfies FrameList;
      }
      return { status, host, mode: menu.mode, canGenerate: menu.generate === true, items: current.map((i) => ({ id: i.id, name: i.name, username: i.username, insecure: i.insecure, seed: avatarSeed(i) })) } satisfies FrameList;
    }
    case 'frame:fill': {
      await touch();
      const it = (await getStore()).get(msg.id);
      // Only a login saved for this frame's site can be sent to it.
      if (!it || it.deletedAt || !isLogin(it.data) || isArchived(it.data) || !matchLogin(it.data, url).matches) throw new RpcError('not_found');
      const res = (await chrome.tabs.sendMessage(tabId, { type: 'fill', username: it.data.username, password: it.data.password }, target(menu))) as { filledPassword?: boolean } | undefined;
      await update('menus', (m) => delete m[slotKey]);
      await markUsed(it.id);
      const fd = registrableDomain(url);
      if (fd) await update('lastFilled', (l) => (l[String(tabId)] = { domain: fd, id: it.id, until: Date.now() + 10 * 60_000 }));
      if (res && !res.filledPassword) {
        const domain = registrableDomain(url);
        if (domain) await update('pendingFill', (p) => (p[String(tabId)] = { domain, id: it.id, until: Date.now() + PENDING_FILL_MS }));
      }
      return { ok: true };
    }
    case 'frame:fillProfile': {
      await touch();
      const it = (await getStore()).get(msg.id);
      if (menu.mode !== 'profile' || !it || it.deletedAt || !isProfile(it.data) || isArchived(it.data)) throw new RpcError('not_found');
      await chrome.tabs.sendMessage(tabId, { type: 'fillProfile', profile: it.data }, target(menu));
      await update('menus', (m) => delete m[slotKey]);
      return { ok: true };
    }
    case 'frame:fillCard': {
      await touch();
      const it = (await getStore()).get(msg.id);
      // Only from a menu the content script opened on a card field (`mode` is fixed when the menu is opened).
      if (menu.mode !== 'card' || !it || it.deletedAt || !isCard(it.data) || isArchived(it.data)) throw new RpcError('not_found');
      const d = it.data;
      const card: CardFill = { cardholder: String(d.cardholder ?? ''), number: String(d.number ?? ''), expMonth: String(d.expMonth ?? ''), expYear: String(d.expYear ?? ''), cvv: String(d.cvv ?? '') };
      await chrome.tabs.sendMessage(tabId, { type: 'fillCard', card }, target(menu));
      await update('menus', (m) => delete m[slotKey]);
      await markUsed(it.id);
      return { ok: true };
    }
    case 'frame:fillOtp': {
      await touch();
      const it = (await getStore()).get(msg.id);
      // Same rule as passwords: only a login saved for this frame's site.
      if (menu.mode !== 'otp' || !it || it.deletedAt || !isLogin(it.data) || isArchived(it.data) || !it.data.totp || !matchLogin(it.data, url).matches) throw new RpcError('not_found');
      const { code } = await totpFor(it.id);
      await chrome.tabs.sendMessage(tabId, { type: 'fillOtp', code }, target(menu));
      await update('menus', (m) => delete m[slotKey]);
      return { ok: true };
    }
    case 'frame:close':
      await closeSlot(tabId, slotKey, menu.frameId, menu.mode === 'save' ? 'closeBar' : 'closeMenu');
      return { ok: true };
    case 'frame:generate':
      return { password: generate(msg.options === undefined ? await generatorOptions() : clampGeneratorOptions(normalizeGenerator(msg.options))) };
    case 'frame:generatorOptions':
      return generatorOptions();
    case 'frame:setGeneratorOptions':
      if (!menu.generate) throw new RpcError('bad_menu');
      await touch();
      return setGeneratorOptions(msg.options);
    case 'frame:unlock':
      if (typeof msg.password !== 'string') throw new RpcError('wrong_password');
      return unlock(msg.password);
    case 'frame:focus':
      await chrome.tabs.sendMessage(tabId, { type: 'focusMenu' }, target(menu));
      return { ok: true };
    case 'frame:useGenerated':
      if (!menu.generate || typeof msg.password !== 'string' || !msg.password) throw new RpcError('bad_menu');
      // A sign-up form gets it in every new-password field; any other password field only in itself.
      await chrome.tabs.sendMessage(tabId, { type: 'fill', target: menu.mode === 'signup' ? 'signup' : 'field', password: msg.password }, target(menu));
      await update('menus', (m) => delete m[slotKey]);
      return { ok: true };
    case 'frame:copied':
      if (!menu.generate) throw new RpcError('bad_menu');
      await scheduleClipboardClear();
      return { ok: true };
    case 'frame:saveInfo': {
      const { decision, pending, username } = await decide(tabId, url);
      const store = await getStore().catch(() => null);
      const categories = store
        ? store.items().filter((i) => !i.deletedAt && isCategory(i.data)).map((i) => ({ id: i.id, name: (i.data as CategoryData).name })).sort((a, b) => a.name.localeCompare(b.name, 'vi'))
        : [];
      const origin = new URL(pending?.url ?? url);
      const existing = decision.kind === 'update' ? store?.get(decision.id) : undefined;
      const name = existing && isLogin(existing.data) ? existing.data.name : (registrableDomain(origin.origin) ?? origin.host);
      const seed = existing && isLogin(existing.data) ? avatarSeed({ url: existing.data.urls[0]?.url ?? '', name: existing.data.name }) : (registrableDomain(origin.origin) ?? origin.host);
      return { decision: decision.kind, host: origin.host, name, username: username || pending?.username || '', seed, categories } satisfies SaveInfo;
    }
    case 'frame:revealPending': {
      // The password the person just typed on this page, shown inside the extension frame on request.
      const { pending } = await decide(tabId, url);
      if (menu.mode !== 'save' || !pending) throw new RpcError('not_found');
      return { password: pending.password };
    }
    case 'frame:openUnlock':
      return { via: await openExtension() };
    case 'frame:save': {
      await touch();
      const { decision, pending } = await decide(tabId, url);
      if (decision.kind === 'locked') throw new RpcError('locked');
      const store = await getStore();
      if (pending && decision.kind === 'save') {
        const origin = new URL(pending.url).origin;
        const data: LoginData = {
          kind: 'login', name: (typeof msg.name === 'string' && msg.name.trim().slice(0, NAME_MAX)) || (registrableDomain(origin) ?? new URL(origin).host), urls: [{ url: origin, match: 'domain' }],
          username: typeof msg.username === 'string' ? msg.username.slice(0, USERNAME_MAX) : pending.username, password: pending.password, notes: '', categoryId: msg.categoryId, favorite: false, passwordUpdatedAt: new Date().toISOString(),
        };
        await store.save(null, data);
      } else if (pending && decision.kind === 'update') {
        const it = store.get(decision.id);
        if (it && isLogin(it.data)) await store.save(it.id, withPasswordChange(it.data, { ...it.data, password: pending.password }), it.revision);
      }
      await update('pendingSave', (p) => delete p[saveKey(tabId, url)]);
      if (pending && (decision.kind === 'save' || decision.kind === 'update')) {
        // The bar stays a moment to confirm, then closes itself (frame:close); its token is of no further use.
        await update('menus', (m) => m[slotKey] && (m[slotKey]!.until = Date.now() + SAVED_NOTICE_MS));
        return { ok: true, done: decision.kind };
      }
      await closeSlot(tabId, slotKey, menu.frameId, 'closeBar');
      return { ok: true, done: null };
    }
    case 'frame:dismiss': {
      if (msg.never) {
        const store = await getStore().catch(() => null);
        if (!store) throw new RpcError('locked');
        const domain = registrableDomain(url);
        const { id, data } = getSettings(store.items());
        if (domain && !data.neverSave.includes(domain)) await store.save(id, { ...data, neverSave: [...data.neverSave, domain] });
      }
      await update('pendingSave', (p) => delete p[saveKey(tabId, url)]);
      await closeSlot(tabId, slotKey, menu.frameId, 'closeBar');
      return { ok: true };
    }
  }
}

export async function openMenuInActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.id !== undefined) await chrome.tabs.sendMessage(tab.id, { type: 'openMenu' }, { frameId: 0 }).catch(() => {});
}

chrome.tabs.onRemoved.addListener((tabId) => {
  void update('frames', (f) => {
    for (const k of Object.keys(f)) if (k.startsWith(`${tabId}:`)) delete f[k];
  });
  void update('menus', (m) => {
    delete m[`${tabId}:menu`];
    delete m[`${tabId}:bar`];
  });
  void update('pendingFill', (p) => delete p[String(tabId)]);
  void update('pendingSave', (p) => {
    for (const k of Object.keys(p)) if (k.startsWith(`${tabId}:`)) delete p[k];
  });
  void update('lastFilled', (l) => delete l[String(tabId)]);
});
