import { matchingLogins } from '@my-password/core';
import { BRAND_GOLD, BRAND_INK } from '@my-password/ui/brand';
import { langReady, t } from '../i18n';
import { getStore, localStatus } from './vault';

type LocalStatus = Awaited<ReturnType<typeof localStatus>>;

/** What the toolbar button shows: a count of logins for the tab, only while unlocked. */
export function badgeState(status: LocalStatus, count: number): { text: string; locked: boolean } {
  if (status !== 'unlocked') return { text: '', locked: status === 'locked' };
  return { text: count <= 0 ? '' : count > 99 ? '99+' : String(count), locked: false };
}

const ICONS = { open: { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png' }, locked: { 16: 'icons/icon-locked-16.png', 32: 'icons/icon-locked-32.png' } };
let shownIcon: 'open' | 'locked' | null = null;

async function setIcon(locked: boolean) {
  const want = locked ? 'locked' : 'open';
  if (shownIcon === want) return;
  shownIcon = want;
  await chrome.action.setIcon({ path: ICONS[want] }).catch(() => {});
}

async function count(url: string | undefined): Promise<number> {
  if (!url || !/^https?:/.test(url)) return 0;
  // Reading the store is not user activity: it never postpones auto-lock.
  const store = await getStore().catch(() => null);
  return store ? matchingLogins(store.items(), url).length : 0;
}

async function paint(tabId: number, status: LocalStatus, url: string | undefined) {
  const state = badgeState(status, status === 'unlocked' ? await count(url) : 0);
  await langReady();
  const title = state.locked ? t.badgeLocked : state.text ? t.badgeCount.replace('{n}', state.text) : t.appName;
  // The tab may be gone by now.
  await chrome.action.setBadgeText({ tabId, text: state.text }).catch(() => {});
  await chrome.action.setTitle({ tabId, title }).catch(() => {});
  return state;
}

/** Recomputes the badge of one tab from its top-level URL. Nothing but a count leaves the vault. */
export async function refreshBadge(tabId: number, url?: string): Promise<void> {
  const status = await localStatus();
  const state = await paint(tabId, status, url ?? (await chrome.tabs.get(tabId).catch(() => null))?.url);
  await setIcon(state.locked);
}

let running: Promise<void> = Promise.resolve();
let queued = false;

/** Recomputes every tab: after unlock, lock, sign-out, sync or a saved item. Calls made while one runs are merged. */
export function refreshBadges(): Promise<void> {
  if (queued) return running;
  queued = true;
  running = running.then(async () => {
    queued = false;
    const status = await localStatus();
    await setIcon(status === 'locked');
    const tabs = await chrome.tabs.query({}).catch(() => []);
    for (const tab of tabs) if (tab.id !== undefined) await paint(tab.id, status, tab.url);
  });
  return running;
}

/** For tests: resolves when no refresh is pending. */
export async function settled(): Promise<void> {
  await new Promise((r) => setTimeout(r, 0));
  await running;
  if (queued) await settled();
}

export function initBadge() {
  void chrome.action.setBadgeBackgroundColor({ color: BRAND_INK }).catch(() => {});
  void chrome.action.setBadgeTextColor?.({ color: BRAND_GOLD }).catch(() => {});
  void refreshBadges();
}
