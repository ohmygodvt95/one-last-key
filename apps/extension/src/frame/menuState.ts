// Highlight and activation rules of the in-page menu, shared by the mouse and the keyboard.
import type { MenuKey } from '../content/keys';

/** One thing the menu can do: fill an item, generate or use a password, open the extension to unlock. */
export type Option = { id: string; kind: 'item' | 'generate' | 'use' | 'unlock'; insecure?: boolean };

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
