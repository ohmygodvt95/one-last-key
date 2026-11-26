import { ApiError } from '@my-password/core';
import { type PopupRequest, type Response, RpcError } from '../shared/messages';
import { handleCallback, loadConfig, normalizeServer, signIn, signOut } from './auth';
import { type FrameMsg, handleContent, handleFrame, openMenuInActiveTab } from './content';
import { getSession, removeLocal, setLocal, setSession } from './storage';
import { handleContextMenu } from './contextMenu';
import { checkAutoLock, fillTab, generatePassword, getLogin, getState, list, lock, reveal, saveLogin, syncIfDue, syncStore, totpFor, touch, unlock } from './vault';

const isExtensionPage = (sender: chrome.runtime.MessageSender) =>
  sender.id === chrome.runtime.id && !!sender.url?.startsWith(chrome.runtime.getURL(''));

async function handlePopup(msg: PopupRequest): Promise<unknown> {
  switch (msg.type) {
    case 'state':
      return getState();
    case 'setServer': {
      const serverUrl = normalizeServer(msg.url);
      const config = await loadConfig(serverUrl);
      await signOut();
      await removeLocal('account', 'snapshot');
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
      return getState();
    case 'unlock':
      return unlock(msg.password);
    case 'lock':
      await lock();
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
    case 'getLogin':
      await touch();
      return getLogin(msg.id);
    case 'saveLogin':
      await touch();
      return saveLogin(msg.login);
    case 'totp':
      await touch();
      return totpFor(msg.id);
    case 'fillTab': {
      await touch();
      const { lastWebTab } = await getSession('lastWebTab');
      return fillTab(msg.id, lastWebTab);
    }
    case 'generate':
      return { password: await generatePassword() };
  }
}

function route(msg: { type?: string }, sender: chrome.runtime.MessageSender): Promise<unknown> | null {
  if (sender.id !== chrome.runtime.id || typeof msg?.type !== 'string') return null;
  if (msg.type.startsWith('cs:')) return isExtensionPage(sender) ? null : handleContent(msg as never, sender);
  if (!isExtensionPage(sender)) return null; // web pages / content scripts cannot use the rest
  if (msg.type.startsWith('frame:')) return handleFrame(msg as FrameMsg, sender);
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
chrome.tabs.onActivated.addListener(({ tabId }) => void rememberTab(tabId));
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (tab.active && (info.url || info.status === 'complete')) void rememberTab(tabId);
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'mp-generate', title: 'Tạo mật khẩu mạnh và điền / Generate & fill', contexts: ['editable'] });
    chrome.contextMenus.create({ id: 'mp-open', title: 'Mở My Password / Open web vault', contexts: ['action'] });
  });
});
chrome.contextMenus.onClicked.addListener((info, tab) => void handleContextMenu(info, tab));

chrome.commands.onCommand.addListener((cmd) => {
  if (cmd === 'open-menu') void openMenuInActiveTab();
});

// Create alarms once: re-creating them on every worker start would keep postponing them.
for (const [name, periodInMinutes] of [['autolock', 1], ['sync', 5]] as const) {
  void chrome.alarms.get(name).then(async (a) => {
    if (!a) await chrome.alarms.create(name, { periodInMinutes });
  });
}
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'autolock') void checkAutoLock();
  if (a.name === 'sync') void syncIfDue();
});
