import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyLogin } from '@my-password/core';
import type { VaultStore } from '@my-password/core';
import userEvent from '@testing-library/user-event';
import { CopyRow, ItemDetail, TotpRow } from './ItemDetail';
import type { LoginItem } from './filters';

const setClipboard = (writeText: (s: string) => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText, readText: async () => '' } });

afterEach(() => vi.useRealTimers());

describe('CopyRow', () => {
  it('says "copied" only when the clipboard write worked', async () => {
    setClipboard(async () => {
      throw new Error('denied');
    });
    render(<CopyRow label="Tên đăng nhập" value="me" />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sao chép' })));
    expect(screen.queryByRole('button', { name: 'Đã sao chép' })).toBeNull();

    const writes: string[] = [];
    setClipboard(async (s) => void writes.push(s));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sao chép' })));
    expect(writes).toEqual(['me']);
    expect(screen.getByRole('button', { name: 'Đã sao chép' })).toBeTruthy();
  });
});

describe('TotpRow', () => {
  it('drops the old code at once when the key changes, and flags an invalid key', async () => {
    const { rerender } = render(<TotpRow secret="GEZDGNBVGY3TQOJQ" />);
    const first = await screen.findByTestId('totp-code');
    expect(first.textContent).toMatch(/^\d{3} \d{3}$/);
    const before = first.textContent;

    rerender(<TotpRow secret="not a valid key!" />);
    expect(screen.queryByTestId('totp-code')).toBeNull();
    expect(screen.getByText('Khóa 2FA không hợp lệ.')).toBeTruthy();

    rerender(<TotpRow secret="JBSWY3DPEHPK3PXP" />);
    expect(screen.queryByText(before!)).toBeNull(); // never shows the previous item's code
    expect((await screen.findByTestId('totp-code')).textContent).toMatch(/^\d{3} \d{3}$/);
  });
});

describe('deleting forever', () => {
  it('asks in a dialog first: cancel and Escape keep the item, confirm purges it', async () => {
    const user = userEvent.setup();
    const onPurge = vi.fn();
    const item = { id: 'a1', revision: 3, updatedAt: '2026-01-01T00:00:00Z', deletedAt: '2026-01-02T00:00:00Z', data: { ...emptyLogin(), name: 'Gmail' } } as unknown as LoginItem;
    const noop = () => {};
    render(
      <ItemDetail mode={{ kind: 'view', item }} categories={[]} store={{} as VaultStore} notice={null} onBack={noop} onEdit={noop} onCancel={noop} onSave={async () => {}} onTrash={noop} onRestore={noop} onPurge={onPurge} />,
    );
    await user.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Xóa vĩnh viễn mục này? Không thể hoàn tác.' });
    expect(dialog).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onPurge).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }));
    await user.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }));
    expect(onPurge).toHaveBeenCalledExactlyOnceWith('a1');
  });
});
