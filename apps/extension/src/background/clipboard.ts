// Clears a copied secret from the clipboard 30 seconds later, even when the popup has closed.
// A service worker cannot touch the clipboard, so an alarm wakes it and a short-lived offscreen
// document does the write. Nothing is ever read from the clipboard.

export const CLIPBOARD_CLEAR_MS = 30_000;
export const CLIPBOARD_ALARM = 'clipboard-clear';

/** A secret was just copied: clear the clipboard after the delay (a newer copy restarts the clock). */
export async function scheduleClipboardClear(now = Date.now()): Promise<void> {
  await chrome.alarms.create(CLIPBOARD_ALARM, { when: now + CLIPBOARD_CLEAR_MS });
}

/** The popup cleared it itself, or the clipboard no longer holds the secret. */
export async function cancelClipboardClear(): Promise<void> {
  await chrome.alarms.clear(CLIPBOARD_ALARM);
}

export async function closeClipboardHelper(): Promise<void> {
  await chrome.offscreen.closeDocument().catch(() => {});
}

/** Opens the helper document, which empties the clipboard and reports back (`offscreen:done`). */
export async function clearClipboardNow(): Promise<void> {
  await closeClipboardHelper(); // one offscreen document at a time
  await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['CLIPBOARD' as chrome.offscreen.Reason], justification: 'Remove a copied password from the clipboard after 30 seconds.' });
}
