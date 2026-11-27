// The clipboard helper (an offscreen document, reason CLIPBOARD). The service worker opens it when
// the auto-clear alarm fires; it empties the clipboard, reports back and is closed again.
// It only ever writes: nothing is read from the clipboard.
import { rpc } from './shared/messages';

function emptyClipboard(): boolean {
  const onCopy = (e: ClipboardEvent) => {
    e.clipboardData?.setData('text/plain', '');
    e.preventDefault();
  };
  // execCommand needs a selection to act on; the copy handler decides what is actually written.
  const field = document.createElement('textarea');
  field.value = ' ';
  document.body.append(field);
  field.select();
  document.addEventListener('copy', onCopy);
  try {
    return document.execCommand('copy');
  } finally {
    document.removeEventListener('copy', onCopy);
    field.remove();
  }
}

emptyClipboard();
void rpc({ type: 'offscreen:done' }).catch(() => {});
