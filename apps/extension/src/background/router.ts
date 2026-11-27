/** Which extension context may send which message.
 * - cs:*: content scripts in web pages
 * - frame:*: the in-page menu / save bar (frame.html)
 * - authCallback: the sign-in redirect page (callback.html)
 * - offscreen:*: the clipboard helper document (offscreen.html)
 * - everything else: the popup (popup.html) */
export function allowedFromSender(msg: { type?: unknown }, sender: chrome.runtime.MessageSender): boolean {
  if (sender.id !== chrome.runtime.id || typeof msg?.type !== 'string') return false;
  const base = chrome.runtime.getURL('');
  const fromExtension = !!sender.url?.startsWith(base);
  const page = fromExtension ? new URL(sender.url!).pathname : '';
  if (msg.type.startsWith('cs:')) return !fromExtension && /^https?:/.test(sender.url ?? '');
  if (msg.type.startsWith('frame:')) return page === '/frame.html';
  if (msg.type === 'authCallback') return page === '/callback.html';
  if (msg.type.startsWith('offscreen:')) return page === '/offscreen.html';
  return page === '/popup.html';
}
