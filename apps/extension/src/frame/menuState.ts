// Highlight and activation rules of the in-page menu, shared by the mouse and the keyboard.
import type { MenuKey } from '../content/keys';

/** One thing the menu can do: fill an item, generate or use a password, type the master password, open the extension to sign in. */
export type Option = { id: string; kind: 'item' | 'generate' | 'use' | 'password' | 'unlock'; insecure?: boolean };

/** What the service worker told the menu (`FrameList`), as far as the options depend on it. */
type Listed = { status: string; mode: string; canGenerate?: boolean; items: { id: string; insecure: boolean }[] };

/** The options of a menu, in the order they are shown. `hasGenerated`: a new password is on display. */
export function menuOptions(data: Listed | null, hasGenerated: boolean): Option[] {
  if (!data) return [];
  // A locked vault opens right here; signing in needs the extension's own window.
  if (data.status === 'locked') return [{ id: 'password', kind: 'password' }];
  if (data.status !== 'unlocked') return [{ id: 'unlock', kind: 'unlock' }];
  const gen: Option[] = data.mode === 'signup' || data.canGenerate ? [hasGenerated ? { id: 'use', kind: 'use' } : { id: 'generate', kind: 'generate' }] : [];
  const items = data.items.map((i): Option => ({ id: i.id, kind: 'item', insecure: i.insecure }));
  // A sign-up form wants a new password first; a login form wants its saved logins first.
  return data.mode === 'signup' ? [...gen, ...items] : [...items, ...gen];
}

export type MenuState = {
  /** The highlighted option; the first one from the start. */
  index: number;
  /** The insecure item that was activated once and waits for the second, confirming activation. */
  confirmId: string | null;
};

export const initialMenuState: MenuState = { index: 0, confirmId: null };

export type MenuAction =
  | { type: 'key'; key: MenuKey }
  /** A click on option `index`. */
  | { type: 'activate'; index: number }
  | { type: 'hover'; index: number }
  /** The list of options changed (loaded, generated a password, vault unlocked). */
  | { type: 'options' };

const move = (state: MenuState, index: number): MenuState => (index === state.index ? state : { index, confirmId: null });

/**
 * Applies an action. `run` is the option to carry out, if any.
 * Nothing runs until `armed` (the frame has been fully visible for the guard time), and an insecure
 * item (https login, http page) runs only on its second activation in a row.
 */
export function menuStep(state: MenuState, action: MenuAction, options: readonly Option[], armed: boolean): { state: MenuState; run: Option | null } {
  const count = options.length;
  const at = count ? Math.min(Math.max(state.index, 0), count - 1) : 0;
  const here: MenuState = at === state.index ? state : { index: at, confirmId: null };
  if (action.type === 'options') {
    const still = here.confirmId !== null && options[at]?.id === here.confirmId;
    return { state: still || here.confirmId === null ? here : { ...here, confirmId: null }, run: null };
  }
  if (!count) return { state: here, run: null };
  if (action.type === 'hover') return { state: action.index >= 0 && action.index < count ? move(here, action.index) : here, run: null };
  if (action.type === 'key' && action.key === 'down') return { state: move(here, (at + 1) % count), run: null };
  if (action.type === 'key' && action.key === 'up') return { state: move(here, (at - 1 + count) % count), run: null };

  const index = action.type === 'activate' ? action.index : at;
  const option = options[index];
  if (!option || !armed) return { state: here, run: null };
  if (option.insecure && here.confirmId !== option.id) return { state: { index, confirmId: option.id }, run: null };
  return { state: { index, confirmId: null }, run: option };
}
