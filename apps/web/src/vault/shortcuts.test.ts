import { describe, expect, it } from 'vitest';
import { type KeyLike, SHORTCUTS, resolveShortcut, shortcutKeys } from './shortcuts';

const key = (k: string, mods: Partial<KeyLike> = {}): KeyLike => ({ key: k, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });
const idle = { typing: false, modal: false };

describe('resolveShortcut', () => {
  it('single keys', () => {
    expect(resolveShortcut(key('/'), idle)).toBe('search');
    expect(resolveShortcut(key('n'), idle)).toBe('new');
    expect(resolveShortcut(key('e'), idle)).toBe('edit');
    expect(resolveShortcut(key('?', { shiftKey: true }), idle)).toBe('help');
    expect(resolveShortcut(key('ArrowDown'), idle)).toBe('next');
    expect(resolveShortcut(key('ArrowUp'), idle)).toBe('prev');
    expect(resolveShortcut(key('Home'), idle)).toBe('first');
    expect(resolveShortcut(key('End'), idle)).toBe('last');
    expect(resolveShortcut(key('x'), idle)).toBeNull();
    expect(resolveShortcut(key('N', { shiftKey: true }), idle)).toBeNull();
    expect(resolveShortcut(key('ArrowDown', { shiftKey: true }), idle)).toBeNull();
  });

  it('Ctrl or Cmd chords', () => {
    for (const mod of [{ ctrlKey: true }, { metaKey: true }]) {
      expect(resolveShortcut(key('k', mod), idle)).toBe('quickFind');
      expect(resolveShortcut(key('C', { ...mod, shiftKey: true }), idle)).toBe('copyPassword');
      expect(resolveShortcut(key('U', { ...mod, shiftKey: true }), idle)).toBe('copyUsername');
      // plain copy, and other browser shortcuts, are left alone
      expect(resolveShortcut(key('c', mod), idle)).toBeNull();
      expect(resolveShortcut(key('n', mod), idle)).toBeNull();
      expect(resolveShortcut(key('K', { ...mod, shiftKey: true }), idle)).toBeNull();
    }
  });

  it('while typing only the chords work', () => {
    const typing = { typing: true, modal: false };
    for (const k of ['/', 'n', 'e', 'ArrowDown', 'Home']) expect(resolveShortcut(key(k), typing)).toBeNull();
    expect(resolveShortcut(key('?', { shiftKey: true }), typing)).toBeNull();
    expect(resolveShortcut(key('k', { ctrlKey: true }), typing)).toBe('quickFind');
    expect(resolveShortcut(key('C', { ctrlKey: true, shiftKey: true }), typing)).toBe('copyPassword');
  });

  it('nothing fires inside a dialog or menu, or with Alt', () => {
    const modal = { typing: false, modal: true };
    for (const k of ['/', 'n', 'e', '?', 'ArrowDown']) expect(resolveShortcut(key(k), modal)).toBeNull();
    expect(resolveShortcut(key('k', { ctrlKey: true }), modal)).toBeNull();
    expect(resolveShortcut(key('n', { altKey: true }), idle)).toBeNull();
    expect(resolveShortcut(key('k', { ctrlKey: true, altKey: true }), idle)).toBeNull();
  });
});

describe('SHORTCUTS', () => {
  it('lists every action once, with platform key caps', () => {
    expect(new Set(SHORTCUTS.map((s) => s.action)).size).toBe(SHORTCUTS.length);
    expect(shortcutKeys('quickFind', false)).toEqual(['Ctrl', 'K']);
    expect(shortcutKeys('quickFind', true)).toEqual(['⌘', 'K']);
    expect(shortcutKeys('copyPassword', true)).toEqual(['⌘', '⇧', 'C']);
    expect(shortcutKeys('search', false)).toEqual(['/']);
  });
});
