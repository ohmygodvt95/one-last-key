import { parseTotp, totpCode } from '@my-password/core';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthEntry } from './authenticator';
import { AuthenticatorView } from './AuthenticatorView';

const KEY = 'JBSWY3DPEHPK3PXP';
const entry = (id: string, name: string, secret = KEY): AuthEntry => ({ id, name, username: `${id}@mail.example`, url: '', secret, favorite: false });

afterEach(cleanup);

describe('AuthenticatorView', () => {
  it('shows each live code; clicking it copies the code, another button opens the item', async () => {
    const onCopy = vi.fn();
    const onOpen = vi.fn();
    render(<AuthenticatorView entries={[entry('gh', 'GitHub'), entry('bad', 'Broken', 'not a key')]} query="" onQuery={() => {}} total={2} onCopy={onCopy} onOpen={onOpen} onAdd={() => {}} />);
    const code = await totpCode(parseTotp(KEY));
    const button = await screen.findByRole('button', { name: 'Sao chép mã của GitHub' });
    await waitFor(() => expect(button.textContent?.replace(/\s/g, '')).toContain(code));
    await userEvent.click(button);
    expect(onCopy).toHaveBeenCalledWith(code);
    // A broken key is reported on its own card; the rest keeps working.
    expect(screen.getByText('Khóa 2FA không hợp lệ.')).toBeTruthy();
    await userEvent.click(screen.getAllByRole('button', { name: 'Mở trong kho' })[0]!);
    expect(onOpen).toHaveBeenCalledWith('gh');
  });

  it('offers to add a code, and says so when nothing exists or nothing matches', async () => {
    const onAdd = vi.fn();
    const { rerender } = render(<AuthenticatorView entries={[]} query="" onQuery={() => {}} total={0} onCopy={() => {}} onOpen={() => {}} onAdd={onAdd} />);
    expect(screen.getByText('Chưa có mã 2FA nào')).toBeTruthy();
    await userEvent.click(screen.getAllByRole('button', { name: 'Thêm mã 2FA' })[0]!);
    expect(onAdd).toHaveBeenCalled();
    rerender(<AuthenticatorView entries={[]} query="zzz" onQuery={() => {}} total={3} onCopy={() => {}} onOpen={() => {}} onAdd={onAdd} />);
    expect(screen.getByText('Không có mã nào khớp.')).toBeTruthy();
  });
});
