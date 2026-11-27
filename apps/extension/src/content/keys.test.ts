import { describe, expect, it } from 'vitest';
import { type KeyContext, type KeyPress, hasOwnPopup, keyIntent } from './keys';

const press = (key: string, p: Partial<KeyPress> = {}): KeyPress => ({ key, isTrusted: true, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, isComposing: false, ...p });
const closed: KeyContext = { menuOpen: false, onField: true, ownPopup: false };
const open: KeyContext = { menuOpen: true, onField: true, ownPopup: false };

describe('keyIntent', () => {
  it('never acts on a key event made by a page script', () => {
    for (const key of ['ArrowDown', 'ArrowUp', 'Enter', 'Escape']) {
      expect(keyIntent(press(key, { isTrusted: false }), closed)).toEqual({ do: 'pass' });
      expect(keyIntent(press(key, { isTrusted: false }), open)).toEqual({ do: 'pass' });
    }
  });

  it('ArrowDown in a recognised field opens the menu', () => {
    expect(keyIntent(press('ArrowDown'), closed)).toEqual({ do: 'open' });
  });

  it('leaves ArrowDown alone outside our fields, with modifiers, while composing, or when the field has its own dropdown', () => {
    expect(keyIntent(press('ArrowDown'), { ...closed, onField: false })).toEqual({ do: 'pass' });
    expect(keyIntent(press('ArrowDown'), { ...closed, ownPopup: true })).toEqual({ do: 'pass' });
    expect(keyIntent(press('ArrowDown', { isComposing: true }), closed)).toEqual({ do: 'pass' });
    for (const mod of ['ctrlKey', 'altKey', 'metaKey', 'shiftKey'] as const) expect(keyIntent(press('ArrowDown', { [mod]: true }), closed)).toEqual({ do: 'pass' });
  });

  it('does nothing with Enter or other keys while the menu is closed', () => {
    for (const key of ['Enter', 'ArrowUp', 'Escape', 'a']) expect(keyIntent(press(key), closed)).toEqual({ do: 'pass' });
  });

  it('forwards arrows and Enter to an open menu', () => {
    expect(keyIntent(press('ArrowDown'), open)).toEqual({ do: 'forward', key: 'down' });
    expect(keyIntent(press('ArrowUp'), open)).toEqual({ do: 'forward', key: 'up' });
    expect(keyIntent(press('Enter'), open)).toEqual({ do: 'forward', key: 'enter' });
  });

  it('keeps forwarding when focus moved off the field but the menu is still open', () => {
    expect(keyIntent(press('Enter'), { ...open, onField: false })).toEqual({ do: 'forward', key: 'enter' });
  });

  it('does not forward modified keys or keys of an input method', () => {
    expect(keyIntent(press('Enter', { ctrlKey: true }), open)).toEqual({ do: 'pass' });
    expect(keyIntent(press('Enter', { shiftKey: true }), open)).toEqual({ do: 'pass' });
    expect(keyIntent(press('Enter', { isComposing: true }), open)).toEqual({ do: 'pass' });
    expect(keyIntent(press('Process'), open)).toEqual({ do: 'pass' });
  });

  it('Esc closes and is kept from the page; Tab closes and moves on', () => {
    expect(keyIntent(press('Escape'), open)).toEqual({ do: 'close', consume: true });
    expect(keyIntent(press('Tab'), open)).toEqual({ do: 'close', consume: false });
    expect(keyIntent(press('Tab', { shiftKey: true }), open)).toEqual({ do: 'close', consume: false });
  });

  it('typing by hand closes the menu, so Enter then submits the form', () => {
    for (const key of ['a', '9', ' ', 'Backspace', 'Delete']) expect(keyIntent(press(key), open)).toEqual({ do: 'close', consume: false });
    expect(keyIntent(press('A', { shiftKey: true }), open)).toEqual({ do: 'close', consume: false });
    for (const key of ['Shift', 'ArrowLeft', 'Home', 'CapsLock']) expect(keyIntent(press(key), open)).toEqual({ do: 'pass' });
  });
});

describe('hasOwnPopup', () => {
  const input = (attrs: Record<string, string>) => {
    const el = document.createElement('input');
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };
  it('spots fields that run their own dropdown', () => {
    expect(hasOwnPopup(input({}))).toBe(false);
    expect(hasOwnPopup(input({ 'aria-haspopup': 'false', 'aria-autocomplete': 'none' }))).toBe(false);
    expect(hasOwnPopup(input({ list: 'countries' }))).toBe(true);
    expect(hasOwnPopup(input({ role: 'combobox' }))).toBe(true);
    expect(hasOwnPopup(input({ 'aria-autocomplete': 'list' }))).toBe(true);
    expect(hasOwnPopup(input({ 'aria-haspopup': 'listbox' }))).toBe(true);
    expect(hasOwnPopup(input({ 'aria-expanded': 'true' }))).toBe(true);
    expect(hasOwnPopup(input({ type: 'number' }))).toBe(true);
  });
});
