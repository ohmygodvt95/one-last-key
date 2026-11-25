import { ApiError } from '@my-password/core';
import { type PopupRequest, type Response, RpcError } from '../shared/messages';
import { handleCallback, loadConfig, normalizeServer, signIn, signOut } from './auth';
import { getSession, removeLocal, setLocal, setSession } from './storage';
import { checkAutoLock, getState, list, lock, reveal, syncStore, touch, unlock } from './vault';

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
      const { lastWebTab } = await getSession('lastWebTab');
      return list(lastWebTab?.url ?? null);
    }
    case 'reveal':
      await touch();
      return reveal(msg.id);
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!isExtensionPage(sender)) return false; // content-script messages are handled in later tasks
  handlePopup(msg as PopupRequest)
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

chrome.alarms.create('autolock', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'autolock') void checkAutoLock();
});
