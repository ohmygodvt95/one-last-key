import { describe, expect, it, vi } from 'vitest';
import type { ToastOptions } from '../components/ui';
import { dicts } from '../i18n';
import { trashWithUndo } from './trash';

function setup(over: { remove?: () => Promise<void>; restore?: () => Promise<void> } = {}) {
  const shown: ToastOptions[] = [];
  const store = { remove: vi.fn(over.remove ?? (async () => {})), restore: vi.fn(over.restore ?? (async () => {})) };
  const toast = { show: (o: ToastOptions | string) => (shown.push(typeof o === 'string' ? { message: o } : o), 'id'), dismiss: () => {} };
  const onError = vi.fn();
  const onRestored = vi.fn();
  return { shown, store, onError, onRestored, run: () => trashWithUndo({ store, id: 'item-1', toast, t: dicts.vi, onError, onRestored }) };
}

describe('trashWithUndo', () => {
  it('moves the item to the trash and offers Undo, which restores that item', async () => {
    const s = setup();
    expect(await s.run()).toBe(true);
    expect(s.store.remove).toHaveBeenCalledExactlyOnceWith('item-1');
    expect(s.shown).toHaveLength(1);
    expect(s.shown[0]).toMatchObject({ message: 'Đã chuyển vào thùng rác', action: { label: 'Hoàn tác' } });
    expect(s.store.restore).not.toHaveBeenCalled();

    s.shown[0]!.action!.onClick();
    await vi.waitFor(() => expect(s.onRestored).toHaveBeenCalledExactlyOnceWith('item-1'));
    expect(s.store.restore).toHaveBeenCalledExactlyOnceWith('item-1');
    expect(s.onError).not.toHaveBeenCalled();
  });

  it('a failed delete shows no toast and reports the error', async () => {
    const boom = new Error('offline');
    const s = setup({ remove: async () => Promise.reject(boom) });
    expect(await s.run()).toBe(false);
    expect(s.shown).toEqual([]);
    expect(s.onError).toHaveBeenCalledExactlyOnceWith(boom);
  });

  it('a failed undo reports the error', async () => {
    const boom = new Error('offline');
    const s = setup({ restore: async () => Promise.reject(boom) });
    await s.run();
    s.shown[0]!.action!.onClick();
    await vi.waitFor(() => expect(s.onError).toHaveBeenCalledExactlyOnceWith(boom));
    expect(s.onRestored).not.toHaveBeenCalled();
  });
});
