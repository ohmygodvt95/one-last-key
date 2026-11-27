import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { createVault, resetDb, signIn } from './helpers';

// The QR pictures encode invented keys (see fixtures/).
const fixture = (name: string) => join(import.meta.dirname, 'fixtures', name);
const URI = 'otpauth://totp/Sao%20Mai:an.nguyen?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Sao%20Mai';
/** A 1×1 white PNG: a picture with no QR code in it. */
const BLANK_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC', 'base64');

test.beforeEach(() => resetDb());

test('2FA key from a QR picture: chosen file, pasted image, and pictures that are not a setup code', async ({ page }) => {
  // Scanning happens in the page: no request may carry the picture anywhere.
  const uploads: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' && (r.postDataBuffer()?.length ?? 0) > 1500 && !/\/api\/|\/realms\//.test(r.url())) uploads.push(r.url());
  });
  await signIn(page);
  await createVault(page);
  await page.getByRole('banner').getByRole('button', { name: 'Thêm' }).click();
  await page.getByLabel('Tên', { exact: true }).fill('Ngân hàng Sao Mai');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Kho-Bau-Rat-Dai-4471');
  const key = page.getByLabel('Khóa 2FA (TOTP)');

  // Not a QR code at all, then a QR code that is just a web address.
  await page.getByTestId('totp-qr-file').setInputFiles({ name: 'blank.png', mimeType: 'image/png', buffer: BLANK_PNG });
  await expect(page.getByText('Không tìm thấy mã QR trong ảnh.')).toBeVisible();
  await page.getByTestId('totp-qr-file').setInputFiles(fixture('url-qr.png'));
  await expect(page.getByText(/không phải mã thiết lập xác thực hai bước/)).toBeVisible();
  await expect(key).toHaveValue('');

  // The button opens a file picker; the chosen picture fills the key.
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Quét mã QR' }).click();
  await (await chooser).setFiles(fixture('totp-qr.png'));
  await expect(key).toHaveValue(URI);
  await expect(page.getByText('Đã đọc mã QR và điền khóa 2FA.')).toBeVisible();

  // Pasting a picture into the field does the same; pasting text still pastes text.
  await key.fill('');
  const png = readFileSync(fixture('totp-qr.png')).toString('base64');
  await key.evaluate((el, b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'screenshot.png', { type: 'image/png' }));
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, png);
  await expect(key).toHaveValue(URI);

  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ngân hàng Sao Mai' })).toBeVisible();
  await expect(page.getByTestId('totp-code')).toHaveText(/^\d{3} \d{3}$/);
  expect(uploads).toEqual([]);
});
