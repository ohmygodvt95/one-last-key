import { createHmac } from 'node:crypto';
import type { Page } from '@playwright/test';
import { MASTER, nav, resetDb, unlock } from './helpers';
import { expect, setUpExtension, test, unlockPopup } from './extension';

// Forgot the master password: an unlocked extension sets a new one after a code from the recovery
// authenticator (docs/superpowers/specs/2026-12-08-device-recovery-totp-design.md).

/** RFC 6238 code (SHA-1, 6 digits, 30 s) for the step `offset` steps from now, as an authenticator app shows it. */
function totp(secretBase32: string, offset = 0): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of secretBase32.replace(/\s+/g, '')) bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / 30) + offset));
  const h = createHmac('sha1', key).update(msg).digest();
  const o = h[h.length - 1]! & 0x0f;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

const NEW_MASTER = 'a brand new master 42';

test.beforeEach(() => resetDb());

test('turn the recovery authenticator on in the web vault, then set a new master password from the extension', async ({ context }) => {
  let web!: Page;
  const popup = await setUpExtension(context, {
    addItems: async (page) => {
      web = page;
      await nav(page).getByRole('button', { name: 'Cài đặt' }).click();
      const section = page.getByTestId('recovery-totp');
      await expect(section).toContainText('Chưa bật.');
      await section.getByRole('button', { name: 'Bật' }).click();
      await section.getByLabel('Master password hiện tại').fill('not my password');
      await section.getByRole('button', { name: 'Bật' }).click();
      await expect(section.getByRole('alert')).toContainText('Master password hiện tại không đúng.');
      await section.getByLabel('Master password hiện tại').fill(MASTER);
      await section.getByRole('button', { name: 'Bật' }).click();
      await expect(section.getByRole('img', { name: 'Mã QR cho app authenticator' })).toBeVisible();
      const secret = (await section.getByTestId('recovery-totp-secret').textContent())!;
      await section.getByLabel('Mã 6 số').fill(totp(secret));
      await section.getByRole('button', { name: 'Xác nhận' }).click();
      await expect(section).toContainText('Đã bật authenticator để khôi phục.');
      await expect(section).toContainText('Đang bật.');
      (page as Page & { secret?: string }).secret = secret;
    },
  });
  const secret = (web as Page & { secret?: string }).secret!;
  await unlockPopup(popup);

  // In the extension: account menu → Forgot master password?
  await popup.getByRole('button', { name: /^Tài khoản:/ }).click();
  await popup.getByRole('menuitem', { name: 'Quên master password?' }).click();
  const dialog = popup.getByRole('dialog', { name: 'Đặt master password mới' });
  await dialog.getByLabel('Mã authenticator').fill('000000');
  await dialog.getByLabel('Master password mới', { exact: true }).fill(NEW_MASTER);
  await dialog.getByLabel('Nhập lại master password mới').fill(NEW_MASTER);
  await dialog.getByRole('button', { name: 'Đặt master password mới' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Mã không đúng');
  // The code used to turn it on is spent; the next one is fine.
  await dialog.getByLabel('Mã authenticator').fill(totp(secret, 1));
  await dialog.getByRole('button', { name: 'Đặt master password mới' }).click();
  await expect(dialog.getByTestId('reset-done')).toBeVisible();
  await dialog.getByRole('button', { name: 'Đóng' }).first().click();
  await expect(popup.getByRole('searchbox')).toBeVisible(); // still unlocked

  // The web vault: the old master password no longer opens it, the new one does.
  await web.reload();
  await web.getByLabel('Master password', { exact: true }).fill(MASTER);
  await web.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(web.getByText('Sai master password.')).toBeVisible();
  await unlock(web, NEW_MASTER);
  await expect(web.getByRole('searchbox')).toBeVisible();
});

test('without the recovery authenticator, the extension points to the recovery key', async ({ context }) => {
  const popup = await setUpExtension(context);
  await unlockPopup(popup);
  await popup.getByRole('button', { name: /^Tài khoản:/ }).click();
  await popup.getByRole('menuitem', { name: 'Quên master password?' }).click();
  const dialog = popup.getByRole('dialog', { name: 'Đặt master password mới' });
  await expect(dialog).toContainText('chưa bật authenticator để khôi phục');
  await expect(dialog.getByLabel('Mã authenticator')).toHaveCount(0);
});
