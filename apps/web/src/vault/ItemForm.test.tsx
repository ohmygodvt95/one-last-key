import { type VaultStore, emptyLogin } from '@my-password/core';
import { TooltipProvider } from '@my-password/ui';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ItemForm } from './ItemForm';

afterEach(cleanup);

const store = { items: () => [] } as unknown as VaultStore; // read by the password generator's settings

function renderShort(onSave = vi.fn(async () => {})) {
  render(
    <TooltipProvider>
      <ItemForm kind="login" isNew totpOnly initial={emptyLogin()} categories={[]} store={store} onSave={onSave} onCancel={() => {}} />
    </TooltipProvider>,
  );
  return onSave;
}

describe('ItemForm, "Add 2FA code"', () => {
  it('asks only for a name, the 2FA key and a username, with the rest one click away', async () => {
    renderShort();
    expect(screen.getByText('Mã 2FA mới')).toBeTruthy();
    expect(screen.getByLabelText('Khóa 2FA (TOTP)')).toBeTruthy();
    expect(screen.queryByLabelText('Mật khẩu')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Thêm trường khác' }));
    expect(screen.getByLabelText('Mật khẩu')).toBeTruthy();
  });

  it('needs a key, and names the item after who issued it', async () => {
    const onSave = renderShort();
    await userEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText('Nhập khóa 2FA hoặc quét mã QR.')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Khóa 2FA (TOTP)'), 'otpauth://totp/GitHub:octo?secret=JBSWY3DPEHPK3PXP&issuer=GitHub');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ kind: 'login', name: 'GitHub', username: 'octo', totp: 'otpauth://totp/GitHub:octo?secret=JBSWY3DPEHPK3PXP&issuer=GitHub' }));
  });
});
