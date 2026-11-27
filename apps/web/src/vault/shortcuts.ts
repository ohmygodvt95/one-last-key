import type { Dict } from '../i18n';

export type ShortcutAction =
  | 'quickFind'
  | 'search'
  | 'new'
  | 'edit'
  | 'copyPassword'
  | 'copyUsername'
  | 'help'
  | 'next'
  | 'prev'
  | 'first'
  | 'last';

export type KeyLike = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>;

/** Where the key was pressed. `typing`: in a text field. `modal`: inside (or behind) an open dialog or menu. */
export type KeyContext = { typing: boolean; modal: boolean };

const PLAIN: Record<string, ShortcutAction> = { '/': 'search', n: 'new', e: 'edit', ArrowDown: 'next', ArrowUp: 'prev', Home: 'first', End: 'last' };
const CHORD: Record<string, ShortcutAction> = { c: 'copyPassword', u: 'copyUsername' };

/**
 * The vault action a key press means, or null.
 * Dialogs and menus keep their own keys; single keys never fire while typing.
 * Ctrl/Cmd chords work from a text field too (search, then Ctrl+Shift+C).
 */
export function resolveShortcut(e: KeyLike, ctx: KeyContext): ShortcutAction | null {
  if (e.altKey || ctx.modal) return null;
  if (e.ctrlKey || e.metaKey) {
    const k = e.key.toLowerCase();
    if (!e.shiftKey) return k === 'k' ? 'quickFind' : null;
    return CHORD[k] ?? null;
  }
  if (ctx.typing) return null;
  if (e.key === '?') return 'help';
  if (e.shiftKey) return null;
  return PLAIN[e.key] ?? null;
}

/** Reads the context of a real event. */
export function keyContext(e: KeyboardEvent): KeyContext {
  const el = e.target instanceof HTMLElement ? e.target : null;
  const typing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  const modal = !!el?.closest('[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]') || !!document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"]');
  return { typing, modal };
}

export const isMac = () => typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

/** The shortcuts as shown to people (cheat sheet, tooltips). `mod` renders as ⌘ on a Mac and Ctrl elsewhere. */
export const SHORTCUTS: readonly { action: ShortcutAction; keys: readonly string[]; label: (t: Dict) => string; group: 'general' | 'list' | 'item' }[] = [
  { action: 'quickFind', keys: ['mod', 'K'], label: (t) => t.shortcutQuickFind, group: 'general' },
  { action: 'search', keys: ['/'], label: (t) => t.shortcutSearch, group: 'general' },
  { action: 'new', keys: ['N'], label: (t) => t.shortcutNew, group: 'general' },
  { action: 'help', keys: ['?'], label: (t) => t.shortcutHelp, group: 'general' },
  { action: 'next', keys: ['↓'], label: (t) => t.shortcutNext, group: 'list' },
  { action: 'prev', keys: ['↑'], label: (t) => t.shortcutPrev, group: 'list' },
  { action: 'first', keys: ['Home'], label: (t) => t.shortcutFirst, group: 'list' },
  { action: 'last', keys: ['End'], label: (t) => t.shortcutLast, group: 'list' },
  { action: 'edit', keys: ['E'], label: (t) => t.edit, group: 'item' },
  { action: 'copyUsername', keys: ['mod', 'Shift', 'U'], label: (t) => t.copyUsername, group: 'item' },
  { action: 'copyPassword', keys: ['mod', 'Shift', 'C'], label: (t) => t.copyPassword, group: 'item' },
];

/** Key caps for an action, for <Tooltip shortcut> and <Kbd>. */
export function shortcutKeys(action: ShortcutAction, mac = isMac()): string[] {
  const s = SHORTCUTS.find((x) => x.action === action);
  return s ? s.keys.map((k) => (k === 'mod' ? (mac ? '⌘' : 'Ctrl') : k === 'Shift' && mac ? '⇧' : k)) : [];
}
