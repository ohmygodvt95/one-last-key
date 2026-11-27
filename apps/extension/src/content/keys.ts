// Decides what a key press in a page means for the in-page menu. Pure, so it can be tested.
// The page keeps focus in its field; the keys that drive the menu are forwarded to the menu frame.

/** The only keys the menu frame ever hears about. */
export type MenuKey = 'down' | 'up' | 'enter';
export const MENU_KEYS: readonly MenuKey[] = ['down', 'up', 'enter'];

export type KeyPress = {
  key: string;
  /** False for events a page script made with dispatchEvent: those never count. */
  isTrusted: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  /** An input method is composing text (Vietnamese Telex, CJK…). */
  isComposing: boolean;
};

export type KeyContext = {
  menuOpen: boolean;
  /** Focus is in a field we recognised (it has our icon). */
  onField: boolean;
  /** The field runs its own dropdown (datalist, combobox): ArrowDown belongs to the page. */
  ownPopup: boolean;
};

export type KeyIntent =
  /** Not ours: the page handles it as usual. */
  | { do: 'pass' }
  /** Open the menu for the focused field (the key is consumed). */
  | { do: 'open' }
  /** Close the menu; `consume` keeps the key from the page (Esc), otherwise it goes through (Tab, typing). */
  | { do: 'close'; consume: boolean }
  /** Hand the key to the menu frame (the key is consumed, so Enter does not submit the form). */
  | { do: 'forward'; key: MenuKey };

const PASS: KeyIntent = { do: 'pass' };

export function keyIntent(e: KeyPress, ctx: KeyContext): KeyIntent {
  if (!e.isTrusted || e.isComposing || e.key === 'Process') return PASS;
  const modified = e.ctrlKey || e.altKey || e.metaKey;
  if (!ctx.menuOpen) {
    return e.key === 'ArrowDown' && !modified && !e.shiftKey && ctx.onField && !ctx.ownPopup ? { do: 'open' } : PASS;
  }
  if (e.key === 'Escape') return { do: 'close', consume: true };
  if (e.key === 'Tab') return { do: 'close', consume: false };
  if (modified) return PASS;
  if (!e.shiftKey) {
    if (e.key === 'ArrowDown') return { do: 'forward', key: 'down' };
    if (e.key === 'ArrowUp') return { do: 'forward', key: 'up' };
    if (e.key === 'Enter') return { do: 'forward', key: 'enter' };
  }
  // The person went on typing by hand: get out of the way, so a later Enter submits their form.
  if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete') return { do: 'close', consume: false };
  return PASS;
}

/** True when the field has a dropdown of its own that ArrowDown opens or moves in. */
export function hasOwnPopup(el: Element): boolean {
  if (el.hasAttribute('list')) return true;
  const role = (el.getAttribute('role') ?? '').toLowerCase();
  if (role === 'combobox' || role === 'spinbutton') return true;
  const auto = (el.getAttribute('aria-autocomplete') ?? 'none').toLowerCase();
  if (auto !== 'none' && auto !== '') return true;
  const popup = (el.getAttribute('aria-haspopup') ?? 'false').toLowerCase();
  if (popup !== 'false' && popup !== '') return true;
  return el.getAttribute('aria-expanded') === 'true' || (el as HTMLInputElement).type === 'number';
}
