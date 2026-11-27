import { rpc } from '../shared/messages';

export const CLEAR_AFTER_MS = 30_000;
let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * Copies text; never throws (the clipboard can be refused, e.g. when the popup lost focus).
 * A secret is cleared again after 30 seconds: by this popup if it is still open (it checks that
 * the clipboard still holds the secret first), otherwise by the service worker's alarm.
 */
export async function copyText(text: string, opts: { secret: boolean }): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return false;
  }
  if (timer) clearTimeout(timer);
  timer = null;
  if (!opts.secret) {
    // Whatever secret was there has just been replaced: nothing left to clear.
    void rpc({ type: 'clipboardSettled' }).catch(() => {});
    return true;
  }
  void rpc({ type: 'clipboardCopied' }).catch(() => {});
  // A little ahead of the alarm, so the careful path wins while the popup is open.
  timer = setTimeout(() => void clearIfUnchanged(text), CLEAR_AFTER_MS - 1500);
  return true;
}

async function clearIfUnchanged(text: string) {
  try {
    if ((await navigator.clipboard.readText()) === text) await navigator.clipboard.writeText('');
    await rpc({ type: 'clipboardSettled' });
  } catch {
    // Reading was refused: the alarm clears it without looking.
  }
}
