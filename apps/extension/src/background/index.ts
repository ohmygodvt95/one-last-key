import { ApiError } from '@my-password/core';
import { langReady, t, watchLang } from '../i18n';
import { type PopupRequest, type Response, RpcError, VAULT_CHANGED } from '../shared/messages';
import { handleCallback, loadConfig, normalizeServer, signIn, signOut } from './auth';
import { type FrameMsg, handleContent, handleFrame, openMenuInActiveTab } from './content';
import { initBadge, refreshBadge, refreshBadges } from './badge';
import { CLIPBOARD_ALARM, cancelClipboardClear, clearClipboardNow, closeClipboardHelper, scheduleClipboardClear } from './clipboard';
import { getSession, removeLocal, setLocal, setSession } from './storage';
import { handleContextMenu } from './contextMenu';
import { checkAutoLock, fillGenerated, fillTab, generatePassword, getStore, generatorOptions, getLogin, getState, list, lock, onVaultChange, reveal, revealCard, resetMasterPassword, saveLogin, setGeneratorOptions, setLockMinutes, syncIfDue, syncStore, totpFor, touch, unlock } from './vault';

import { allowedFromSender } from './router';
import { checkTypedKey, saveCode } from './addCode';
import { areaPicked, scanPage, startAreaPick, takeScanOutcome } from './scan';

async function handlePopup(msg: PopupRequest): Promise<unknown> {
  switch (msg.type) {
    case 'state':
      return getState();
    case 'setServer': {
      const serverUrl = normalizeServer(msg.url);
      const config = await loadConfig(serverUrl);
      await signOut();
      await lock(); // drops the decrypted store of the old server and clears the badges
      await removeLocal('account', 'snapshot', 'recent');
      await setLocal({ serverUrl, config });
      return getState();
    }
    case 'signIn':
      return signIn();
    case 'authCallback':
      await handleCallback(msg.url);
      return getState();
    case 'signOut':
      await signOut();
      await lock();
      // A password copied moments ago must not outlive the session.
      if (await chrome.alarms.get(CLIPBOARD_ALARM)) {
        await cancelClipboardClear();
        await clearClipboardNow().catch(() => {});
      }
      return getState();
    case 'unlock':
      return unlock(msg.password);
    case 'lock':
      await lock();
      return getState();
    case 'setLockMinutes':
      await setLockMinutes(msg.minutes);
      return getState();
    case 'resetMasterPassword':
      await resetMasterPassword(msg.code, msg.password);
      return getState();
    case 'sync':
      await touch();
      return { offline: !(await syncStore()) };
    case 'list': {
      await touch();
      await syncIfDue();
      const { lastWebTab } = await getSession('lastWebTab');
      return list(lastWebTab?.url ?? null);
    }
    case 'reveal':
      await touch();
      return reveal(msg.id);
    case 'revealCard':
      await touch();
      return revealCard(msg.id);
    case 'getLogin':
      await touch();
      return getLogin(msg.id);
    case 'saveLogin':
      await touch();
      return saveLogin(msg.login);
    case 'totp':
      await touch();
      return totpFor(msg.id, { peek: msg.peek === true });
    case 'fillTab': {
      await touch();
      const { lastWebTab } = await getSession('lastWebTab');
      return fillTab(msg.id, lastWebTab);
    }
    case 'generate':
      return { password: await generatePassword() };
    case 'generatorOptions':
      return generatorOptions();
    case 'setGeneratorOptions':
      await touch();
      return setGeneratorOptions(msg.options);
    case 'fillGenerated': {
      await touch();
      const { lastWebTab } = await getSession('lastWebTab');
      return fillGenerated(msg.password, lastWebTab);
    }
    case 'clipboardCopied':
      return scheduleClipboardClear();
    case 'clipboardSettled':
      return cancelClipboardClear();
    case 'scanPage':
      await touch();
      return scanPage();
    case 'scanArea':
      await touch();
      await getStore(); // locked: say so now, not after the person dragged a box
      return startAreaPick();
    case 'scanOutcome':
      return takeScanOutcome();
    case 'checkTotpKey': {
      await touch();
      const { lastWebTab } = await getSession('lastWebTab');
      return checkTypedKey(msg.key, lastWebTab?.url ?? null);
    }
    case 'saveTotp':
      await touch();
      return saveCode(msg.target);
  }
}

/** The clipboard helper reports that it is done. */
async function handleOffscreen(msg: { type: string }): Promise<unknown> {
  if (msg.type === 'offscreen:done') await closeClipboardHelper();
  return null;
}

function route(msg: { type?: string }, sender: chrome.runtime.MessageSender): Promise<unknown> | null {
  if (!allowedFromSender(msg, sender)) return null;
  const type = msg.type as string;
  if (type === 'cs:areaPicked') return areaPicked(msg as never, sender);
  if (type.startsWith('cs:')) return handleContent(msg as never, sender);
  if (type.startsWith('frame:')) return handleFrame(msg as FrameMsg, sender);
  if (type.startsWith('offscreen:')) return handleOffscreen(msg as { type: string });
  return handlePopup(msg as PopupRequest);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const work = route(msg, sender);
  if (!work) return false;
  work
    .then((data) => sendResponse({ ok: true, data } satisfies Response))
    .catch((e: unknown) => {
      const code = e instanceof RpcError ? e.code : e instanceof ApiError ? e.code : 'error';
      sendResponse({ ok: false, code, message: e instanceof Error ? e.message : String(e) } satisfies Response);
    });
  return true;
});

// Remember the last web page the user looked at: the popup matches logins against it.
async function rememberTab(tabId: number) {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (tab?.url && /^https?:/.test(tab.url)) await setSession({ lastWebTab: { id: tabId, url: tab.url } });
}
chrome.tabs.onActivated.addListener(({ tabId }) => {
  void rememberTab(tabId);
  void refreshBadge(tabId);
});
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (tab.active && (info.url || info.status === 'complete')) void rememberTab(tabId);
  // The badge follows the tab to its new page (the browser drops the old count on navigation).
  if (info.url || info.status) void refreshBadge(tabId, tab.url);
});

// Unlock, lock, sign-out, sync, a saved item: recount the badges and let open pages and in-page frames refresh.
let announcing: ReturnType<typeof setTimeout> | null = null;
onVaultChange(() => {
  void refreshBadges();
  // A sync changes many items in a row: one announcement for the burst.
  if (announcing) return;
  announcing = setTimeout(() => {
    announcing = null;
    void chrome.runtime.sendMessage({ type: VAULT_CHANGED }).catch(() => {});
  }, 100);
});
initBadge();

// Right-click entries, in the picked language (made again when it changes).
async function setUpContextMenus() {
  await langReady();
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'mp-generate', title: t.contextGenerate, contexts: ['editable'] });
    chrome.contextMenus.create({ id: 'mp-open', title: t.openWebVault, contexts: ['action'] });
  });
}
chrome.runtime.onInstalled.addListener(() => void setUpContextMenus());
// A language picked in the popup: the worker's own text follows (menus, toolbar titles, page notes).
void langReady();
watchLang(() => {
  void setUpContextMenus();
  void refreshBadges();
});
chrome.contextMenus.onClicked.addListener((info, tab) => void handleContextMenu(info, tab));

chrome.commands.onCommand.addListener((cmd) => {
  if (cmd === 'open-menu') void openMenuInActiveTab();
});

// Content scripts never need extension storage: keep the refresh token and ciphertext out of their reach.
void chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});

// Create alarms once: re-creating them on every worker start would keep postponing them.
for (const [name, periodInMinutes] of [['autolock', 1], ['sync', 5]] as const) {
  void chrome.alarms.get(name).then(async (a) => {
    if (!a) await chrome.alarms.create(name, { periodInMinutes });
  });
}
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'autolock') void checkAutoLock();
  if (a.name === 'sync') void syncIfDue();
  if (a.name === CLIPBOARD_ALARM) void clearClipboardNow().catch(() => {});
});
