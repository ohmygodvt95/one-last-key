import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CopyRow, TotpRow } from './ItemDetail';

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
