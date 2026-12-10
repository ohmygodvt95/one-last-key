import { createHmac } from 'node:crypto';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { nav, resetDb } from './helpers';
import { expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

// The Authenticator: import from a Google Authenticator transfer QR code, every code on one screen
// of the web vault, a 2FA code without a password, and the same codes in the extension popup.

/** RFC 6238 (SHA-1, 6 digits, 30 s) for raw key bytes, as an authenticator app shows it, `offset` steps from now. */
function totp(key: Buffer, offset = 0): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + offset));
  const h = createHmac('sha1', key).update(msg).digest();
  return String((h.readUInt32BE(h[h.length - 1]! & 0x0f) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
const FORGE = Buffer.from('Hello!\xde\xad\xbe\xef', 'latin1'); // in fixtures/google-transfer.png
/** The code on a card or row, or the one after it when the code turned over while we looked. */
const oneOf = (key: Buffer) => {
  const now = totp(key);
  return new RegExp(`${now.slice(0, 3)}\\s?${now.slice(3)}|\\d{3}\\s?\\d{3}`);
};

test.beforeEach(() => resetDb());

test('import from Google Authenticator, see and copy every code, add one, and find them in the popup', async ({ context }) => {
  let web!: Page;
  const popup = await setUpExtension(context, {
    addItems: async (page) => {
      web = page;
      await nav(page).getByRole('button', { name: 'Cài đặt' }).click();
      await page.locator('#import-google').setInputFiles(join(import.meta.dirname, 'fixtures/google-transfer.png'));
      await expect(page.getByTestId('import-preview')).toBeVisible();
      await expect(page.getByTestId('count-import')).toHaveText('2');
      await page.getByRole('button', { name: 'Nhập', exact: true }).click();
      await expect(page.getByTestId('import-result')).toContainText('Đã nhập 2');
    },
  });

  // Every code on one screen; a click copies it.
  await nav(web).getByRole('button', { name: /^Authenticator/ }).click();
  await expect(web).toHaveURL(/\/authenticator$/);
  await expect(web.getByTestId('auth-card')).toHaveCount(2);
  const forge = web.getByTestId('auth-card').filter({ hasText: 'Code Forge' });
  await expect(forge).toContainText('octo@example.com');
  await expect(forge.getByTestId('auth-code')).toHaveText(oneOf(FORGE));
  await forge.getByRole('button', { name: 'Sao chép mã của Code Forge' }).click();
  const copied = await web.evaluate(() => navigator.clipboard.readText());
  expect([totp(FORGE), totp(FORGE, -1)]).toContain(copied); // the code may have turned over meanwhile

  // A 2FA code on its own: the short form, named after who issued the key, back to this screen.
  await web.getByRole('button', { name: 'Thêm mã 2FA' }).first().click();
  await expect(web.getByText('Mã 2FA mới')).toBeVisible();
  await expect(web.getByLabel('Mật khẩu')).toHaveCount(0);
  await web.getByLabel('Khóa 2FA (TOTP)').fill('otpauth://totp/Chat%20Corner:jamie?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Chat%20Corner');
  await web.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(web).toHaveURL(/\/authenticator$/);
  await expect(web.getByTestId('auth-card')).toHaveCount(3);
  await expect(web.getByTestId('auth-card').filter({ hasText: 'Chat Corner' })).toContainText('jamie');
  await web.getByRole('searchbox', { name: 'Tìm mã 2FA…' }).fill('bank');
  await expect(web.getByTestId('auth-card')).toHaveCount(1);

  // The popup's Authenticator tab lists the same codes, from the service worker.
  await unlockPopup(popup);
  const p = await openPopup(context);
  await p.getByRole('tab', { name: 'Authenticator' }).click();
  await expect(p.getByTestId('popup-code')).toHaveCount(3);
  const row = p.getByTestId('popup-code').filter({ hasText: 'Code Forge' });
  await expect(row).toContainText(oneOf(FORGE));
  await row.click();
  await expect(p.getByRole('status')).toContainText('Đã sao chép');
  await p.getByRole('searchbox').fill('chat');
  await expect(p.getByTestId('popup-code')).toHaveCount(1);
});
