import { langReady, t } from '../i18n';
import { RpcError, type ScanOutcome, type TotpDraft } from '../shared/messages';
import { prepareKey } from './addCode';
import { type Rect, decodeScreenshot, readTotpText } from './qrScan';
import { getSession, removeSession, setSession } from './storage';

const PICK_MS = 2 * 60_000;

/** The web page the popup belongs to, as long as it is still the visible tab of its window. */
async function visiblePage(): Promise<chrome.tabs.Tab & { id: number; url: string }> {
  const { lastWebTab } = await getSession('lastWebTab');
  const tab = lastWebTab ? await chrome.tabs.get(lastWebTab.id).catch(() => null) : null;
  if (!tab?.id || !tab.active || !tab.url || !/^https?:/.test(tab.url)) throw new RpcError('no_page');
  return tab as chrome.tabs.Tab & { id: number; url: string };
}

async function screenshot(windowId: number): Promise<Blob> {
  let dataUrl: string;
  try {
    dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
  } catch {
    throw new RpcError('no_capture'); // pages the browser keeps extensions out of
  }
  return (await fetch(dataUrl)).blob();
}

/** "Scan the QR code on this page": what the visible part of the page shows. */
export async function scanPage(): Promise<TotpDraft> {
  const tab = await visiblePage();
  const key = readTotpText(await decodeScreenshot(await screenshot(tab.windowId)));
  return prepareKey(key, tab.url);
}

/** "Pick an area": the page lets the person drag a box; the popup closes meanwhile. */
export async function startAreaPick(): Promise<void> {
  const tab = await visiblePage();
  await setSession({ areaPick: { tabId: tab.id, until: Date.now() + PICK_MS } });
  await langReady();
  const res = (await chrome.tabs.sendMessage(tab.id, { type: 'pickArea', hint: t.scanAreaHint }, { frameId: 0 }).catch(() => undefined)) as { ok?: boolean } | undefined;
  if (!res?.ok) {
    await removeSession('areaPick');
    throw new RpcError('no_page');
  }
}

/**
 * The box the person dragged (only from the top frame of the tab that was asked to). Reads it, keeps
 * what it found for the popup, and opens the popup when the browser allows; otherwise the page says
 * where to look. Returns the line the page shows, or null.
 */
export async function areaPicked(msg: { rect?: Rect; viewportWidth?: number } | null, sender: chrome.runtime.MessageSender): Promise<{ message: string | null; ok: boolean }> {
  const { areaPick } = await getSession('areaPick');
  const tab = sender.tab;
  if (!areaPick || areaPick.until < Date.now() || !tab?.id || tab.id !== areaPick.tabId || sender.frameId !== 0) throw new RpcError('bad_request');
  await removeSession('areaPick');
  if (!msg?.rect) return { message: null, ok: false }; // cancelled
  const { x, y, width, height } = msg.rect;
  if (![x, y, width, height, msg.viewportWidth].every((n) => typeof n === 'number' && Number.isFinite(n))) throw new RpcError('bad_request');
  let outcome: ScanOutcome;
  try {
    const text = await decodeScreenshot(await screenshot(tab.windowId), { rect: { x, y, width, height }, viewportWidth: msg.viewportWidth! });
    outcome = { draft: await prepareKey(readTotpText(text), tab.url ?? null) };
  } catch (e) {
    outcome = { error: e instanceof RpcError ? e.code : 'error' };
  }
  await setSession({ scanOutcome: { outcome, until: Date.now() + PICK_MS } });
  await langReady();
  const opened = await chrome.action.openPopup().then(
    () => true,
    () => false,
  );
  if (opened) return { message: null, ok: 'draft' in outcome };
  if ('draft' in outcome) return { message: t.scanAreaRead, ok: true };
  return { message: t.errors[outcome.error] ?? t.errors.error!, ok: false };
}

/** The outcome of the last box pick, handed to the popup once. */
export async function takeScanOutcome(): Promise<ScanOutcome | null> {
  const { scanOutcome } = await getSession('scanOutcome');
  if (!scanOutcome) return null;
  await removeSession('scanOutcome');
  return scanOutcome.until < Date.now() ? null : scanOutcome.outcome;
}
