import { b64urlEncode, isLogin, matchLogin, randomBytes, registrableDomain } from '@my-password/core';
import { RpcError } from '../shared/messages';
import { getSession, setSession } from './storage';
import { getState, getStore, list, touch } from './vault';

export const PENDING_FILL_MS = 3 * 60_000;
const MENU_TTL_MS = 5 * 60_000;

const key = (tabId: number, frameId: number) => `${tabId}:${frameId}`;

type Sender = chrome.runtime.MessageSender;
type ContentMsg = { type: 'cs:hello' } | { type: 'cs:openMenu'; mode: 'fill' | 'signup' } | { type: 'cs:pending' };
export type FrameMsg =
  | { type: 'frame:list'; frameId: number; token: string }
  | { type: 'frame:fill'; frameId: number; token: string; id: string }
  | { type: 'frame:close'; frameId: number; token: string };

export type FrameList = { status: string; host: string; mode: 'fill' | 'signup'; items: { id: string; name: string; username: string; insecure: boolean }[] };

async function update<K extends 'frames' | 'menus' | 'pendingFill'>(k: K, fn: (v: NonNullable<Awaited<ReturnType<typeof getSession<K>>>[K]>) => void) {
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
  switch (msg.type) {
    case 'cs:hello':
      await update('frames', (f) => (f[key(tabId, frameId)] = url));
      return { frameId };
    case 'cs:openMenu': {
      await update('frames', (f) => (f[key(tabId, frameId)] = url));
      const token = b64urlEncode(randomBytes(16));
      await update('menus', (m) => (m[String(tabId)] = { token, frameId, mode: msg.mode === 'signup' ? 'signup' : 'fill', until: Date.now() + MENU_TTL_MS }));
      return { token };
    }
    case 'cs:pending': {
      const { pendingFill } = await getSession('pendingFill');
      const p = pendingFill?.[String(tabId)];
      if (!p || p.until < Date.now() || p.domain !== registrableDomain(url)) return null;
      await update('pendingFill', (m) => delete m[String(tabId)]);
      const it = (await getStore().catch(() => null))?.get(p.id);
      if (!it || it.deletedAt || !isLogin(it.data) || !matchLogin(it.data, url).matches) return null;
      return { username: it.data.username, password: it.data.password };
    }
  }
}

/** Verifies that a menu frame belongs to a menu the content script opened. */
async function menuFor(msg: FrameMsg, sender: Sender) {
  const tabId = sender.tab?.id;
  if (tabId === undefined) throw new RpcError('bad_sender');
  const { menus, frames } = await getSession('menus', 'frames');
  const m = menus?.[String(tabId)];
  if (!m || m.token !== msg.token || m.frameId !== msg.frameId || m.until < Date.now()) throw new RpcError('bad_menu');
  const url = frames?.[key(tabId, m.frameId)];
  if (!url) throw new RpcError('bad_menu');
  return { tabId, menu: m, url };
}

export async function handleFrame(msg: FrameMsg, sender: Sender): Promise<unknown> {
  const { tabId, menu, url } = await menuFor(msg, sender);
  switch (msg.type) {
    case 'frame:list': {
      const host = new URL(url).host;
      const { status } = await getState();
      if (status !== 'unlocked') return { status, host, mode: menu.mode, items: [] } satisfies FrameList;
      await touch();
      const { current } = await list(url);
      return { status, host, mode: menu.mode, items: current.map(({ id, name, username, insecure }) => ({ id, name, username, insecure })) } satisfies FrameList;
    }
    case 'frame:fill': {
      await touch();
      const it = (await getStore()).get(msg.id);
      // Only a login saved for this frame's site can be sent to it.
      if (!it || it.deletedAt || !isLogin(it.data) || !matchLogin(it.data, url).matches) throw new RpcError('not_found');
      const res = (await chrome.tabs.sendMessage(tabId, { type: 'fill', username: it.data.username, password: it.data.password }, { frameId: menu.frameId })) as { filledPassword?: boolean } | undefined;
      await update('menus', (m) => delete m[String(tabId)]);
      if (res && !res.filledPassword) {
        const domain = registrableDomain(url);
        if (domain) await update('pendingFill', (p) => (p[String(tabId)] = { domain, id: it.id, until: Date.now() + PENDING_FILL_MS }));
      }
      return { ok: true };
    }
    case 'frame:close':
      await update('menus', (m) => delete m[String(tabId)]);
      await chrome.tabs.sendMessage(tabId, { type: 'closeMenu' }, { frameId: menu.frameId }).catch(() => {});
      return { ok: true };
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
  void update('menus', (m) => delete m[String(tabId)]);
  void update('pendingFill', (p) => delete p[String(tabId)]);
});
