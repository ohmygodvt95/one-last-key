import { createHmac } from 'node:crypto';
import type { BrowserContext, Page } from '@playwright/test';
import { SITE_A, resetDb } from './helpers';
import { addLogin, expect, popupUrl, setUpExtension, test, unlockPopup } from './extension';

// Add a 2FA code from the popup: scan the QR code the open page shows (all of it, or a dragged box),
// attach it to the site's login or make a new item, and see the first code to finish the setup.
// The page is sites/twofa.html (made by fixtures/make-twofa-site.mjs); its key is JBSWY3DPEHPK3PXP.

const KEY = Buffer.from('Hello!\xde\xad\xbe\xef', 'latin1'); // JBSWY3DPEHPK3PXP
function totp(offset = 0): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + offset));
  const h = createHmac('sha1', KEY).update(msg).digest();
  return String((h.readUInt32BE(h[h.length - 1]! & 0x0f) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
const codeNow = () => new RegExp(`${totp().slice(0, 3)}\\s?${totp().slice(3)}|${totp(1).slice(0, 3)}\\s?${totp(1).slice(3)}`);

/** The popup as the toolbar shows it: its own window, so the site stays the visible tab of its window. */
async function popupWindow(context: BrowserContext): Promise<Page> {
  const sw = context.serviceWorkers()[0]!;
  const opened = context.waitForEvent('page', { predicate: (p) => p.url().startsWith(popupUrl) });
  await sw.evaluate((url) => chrome.windows.create({ url, type: 'popup', width: 380, height: 620 }), popupUrl);
  return opened;
}

test.beforeEach(() => resetDb());

test('scan the QR code on the page into the site’s login, then a dragged box into a new item', async ({ context }) => {
  const popup = await setUpExtension(context, { addItems: (page) => addLogin(page, 'Sample Forge', SITE_A, 'octo@example.com', 'pw-1') });
  await unlockPopup(popup);
  await popup.close();
  const site = await context.newPage();
  await site.goto(`${SITE_A}/twofa.html`);
  await site.bringToFront();

  // The whole visible page: the login of this site for the key's account is picked already.
  let p = await popupWindow(context);
  await p.getByRole('tab', { name: 'Authenticator' }).click();
  await p.getByRole('button', { name: 'Thêm mã 2FA' }).first().click();
  await p.getByRole('button', { name: 'Quét mã QR trên trang này' }).click();
  await expect(p.getByText('Sample Forge · octo@example.com')).toBeVisible();
  await expect(p.getByRole('radio', { name: /Sample Forge/ })).toBeChecked();
  await p.getByRole('button', { name: 'Lưu' }).click();
  await expect(p.getByRole('heading', { name: 'Đã lưu mã 2FA' })).toBeVisible();
  await expect(p.getByTestId('popup-code')).toContainText(codeNow());
  await p.getByRole('button', { name: 'Xong' }).click();
  await expect(p.getByTestId('popup-code')).toHaveCount(1);
  await p.close();

  // A dragged box: the popup closes, the page takes the drag, the popup comes back with what it held.
  p = await popupWindow(context);
  await p.getByRole('tab', { name: 'Authenticator' }).click();
  await p.getByRole('button', { name: 'Thêm mã 2FA' }).first().click();
  const closed = p.waitForEvent('close');
  await p.getByRole('button', { name: 'Chọn vùng để quét' }).click();
  await closed;
  await site.bringToFront();
  // The toolbar popup the browser opens by itself is out of the test's reach: act as a browser that cannot
  // open it, so the page says where to look and the popup, opened again, carries on.
  await context.serviceWorkers()[0]!.evaluate(() => {
    (chrome.action as { openPopup: () => Promise<void> }).openPopup = () => Promise.reject(new Error('no popup in this test'));
  });
  const box = (await site.locator('#qr').boundingBox())!;
  await expect(site.locator('my-password-area')).toBeAttached();
  await site.mouse.move(box.x - 10, box.y - 10);
  await site.mouse.down();
  await site.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await site.mouse.move(box.x + box.width + 10, box.y + box.height + 10, { steps: 4 });
  await site.mouse.up();
  await expect(site.locator('my-password-area')).toHaveCount(0);
  await expect(site.locator('my-password-note')).toBeAttached(); // "QR code read. Click the One Last Key icon…"
  p = await popupWindow(context);
  await expect(p.getByRole('heading', { name: 'Thêm mã 2FA' })).toBeVisible();
  await expect(p.getByRole('radio', { name: /Sample Forge/ })).toBeVisible(); // it already has a code now
  await p.getByRole('radio', { name: 'Mục mới' }).check();
  await expect(p.getByLabel('Tên')).toHaveValue('Sample Forge');
  await p.getByLabel('Tên').fill('Sample Forge (backup)');
  await p.getByRole('button', { name: 'Lưu' }).click();
  await expect(p.getByTestId('popup-code')).toContainText(codeNow());
  await p.getByRole('button', { name: 'Xong' }).click();
  await expect(p.getByTestId('popup-code')).toHaveCount(2);
});

test('says so when the page shows no QR code, and takes a typed key instead', async ({ context }) => {
  const popup = await setUpExtension(context);
  await unlockPopup(popup);
  await popup.close();
  const site = await context.newPage();
  await site.goto(`${SITE_A}/otp.html`);
  await site.bringToFront();
  const p = await popupWindow(context);
  await p.getByRole('tab', { name: 'Authenticator' }).click();
  await p.getByRole('button', { name: 'Thêm mã 2FA' }).first().click();
  await p.getByRole('button', { name: 'Quét mã QR trên trang này' }).click();
  await expect(p.getByRole('alert')).toContainText('Không thấy mã QR');
  await p.getByLabel('Khóa 2FA').fill('jbsw y3dp ehpk 3pxp');
  await p.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(p.getByRole('radio', { name: 'Mục mới' })).toBeChecked();
  await p.getByLabel('Tên').fill('Typed');
  await p.getByRole('button', { name: 'Lưu' }).click();
  await expect(p.getByTestId('popup-code')).toContainText(codeNow());
});
