import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { createVault, listItem, nav, resetDb, signIn, unlock } from './helpers';

const fixture = (name: string) => join(import.meta.dirname, 'fixtures', name);
const generated = (page: Page) => page.getByRole('dialog').getByTestId('generated-password');

test.beforeEach(async ({ context }) => {
  resetDb();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

async function openSettings(page: Page) {
  await nav(page).getByRole('button', { name: 'Cài đặt' }).click();
  await expect(page.getByRole('heading', { name: 'Cài đặt' })).toBeVisible();
}

async function importFile(page: Page, file: string) {
  await page.locator('#import-file').setInputFiles(file);
  await expect(page.getByTestId('import-preview')).toBeVisible();
}

test('password generator: options, copy, use in form, remembered', async ({ page }) => {
  await signIn(page);
  await createVault(page);

  // The header holds only search and Add; the generator is in the sidebar.
  await nav(page).getByRole('button', { name: 'Tạo mật khẩu' }).click();
  const dialog = page.getByRole('dialog');
  await expect(generated(page)).toHaveText(/^.{20}$/);
  // Typed key by key, like a person would
  await dialog.getByRole('spinbutton', { name: 'Độ dài' }).fill('');
  await dialog.getByRole('spinbutton', { name: 'Độ dài' }).pressSequentially('16');
  await expect(generated(page)).toHaveText(/^.{16}$/);
  await dialog.getByRole('spinbutton', { name: 'Độ dài' }).fill('32');
  await expect(generated(page)).toHaveText(/^.{32}$/);

  for (const name of ['Chữ hoa (A-Z)', 'Chữ thường (a-z)', 'Ký hiệu (!@#…)']) await dialog.getByRole('switch', { name }).click();
  await expect(generated(page)).toHaveText(/^[0-9]{32}$/);
  await expect(dialog.getByRole('switch', { name: 'Chữ số (0-9)' })).toBeDisabled();

  // Regenerate gives a different value of the same shape
  const first = await generated(page).textContent();
  await dialog.getByRole('button', { name: 'Tạo lại' }).click();
  await expect(generated(page)).not.toHaveText(first!);
  await expect(generated(page)).toHaveText(/^[0-9]{32}$/);

  // Passphrase: 6 words separated by '.'
  await dialog.getByRole('radio', { name: 'Cụm từ' }).click();
  await dialog.getByRole('spinbutton', { name: 'Số từ' }).fill('6');
  await dialog.getByRole('textbox', { name: 'Ký tự ngăn cách' }).fill('.');
  await expect(generated(page)).toHaveText(/^[a-z-]+(\.[a-z-]+){5}$/);

  // Copy puts exactly the shown value on the clipboard (and saves the options)
  const phrase = (await generated(page).textContent())!;
  await dialog.getByRole('button', { name: 'Sao chép' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(phrase);
  await page.keyboard.press('Escape');

  // Use from the item form
  await page.getByRole('banner').getByRole('button', { name: 'Thêm' }).click();
  await page.getByLabel('Tên', { exact: true }).fill('Generated');
  await page.getByRole('button', { name: 'Tạo mật khẩu' }).last().click();
  await expect(generated(page)).toHaveText(/^[a-z-]+(\.[a-z-]+){5}$/); // remembered within the session
  const toUse = (await generated(page).textContent())!;
  await page.getByRole('button', { name: 'Dùng mật khẩu này' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveValue(toUse);
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.getByRole('button', { name: 'Hiện' }).click();
  await expect(page.getByTestId('password-value')).toHaveText(toUse);

  // Options survive a reload (stored encrypted in the settings item)
  await page.reload();
  await unlock(page);
  await nav(page).getByRole('button', { name: 'Tạo mật khẩu' }).click();
  await expect(page.getByRole('dialog').getByRole('radio', { name: 'Cụm từ' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('dialog').getByRole('spinbutton', { name: 'Số từ' })).toHaveValue('6');
  await expect(generated(page)).toHaveText(/^[a-z-]+(\.[a-z-]+){5}$/);
});

test('import LastPass and Chrome CSV with duplicates', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await openSettings(page);

  await importFile(page, fixture('lastpass.csv'));
  await expect(page.getByText('LastPass (CSV)')).toBeVisible();
  await expect(page.getByTestId('count-import')).toHaveText('4');
  await expect(page.getByTestId('count-duplicates')).toHaveText('1');
  await expect(page.getByTestId('count-notes')).toHaveText('1');
  await expect(page.getByTestId('new-categories')).toHaveText('Ngân hàng, Notes'); // Notes: folder of the secure note
  await page.getByRole('button', { name: 'Nhập', exact: true }).click();
  await expect(page.getByTestId('import-result')).toContainText('Đã nhập 5');

  // Items, category, favorite and multi-line notes
  await nav(page).getByRole('button', { name: /Tất cả/ }).click();
  for (const n of ['GitHub', 'Vietcombank', 'Shopee Việt Nam', 'Gmail']) await expect(listItem(page, new RegExp(n))).toBeVisible();
  await expect(listItem(page, /Wifi nhà/)).toBeVisible(); // "All" lists every kind, notes included
  await nav(page).getByRole('button', { name: /Đăng nhập/ }).click();
  await expect(listItem(page, /GitHub/)).toBeVisible();
  await expect(listItem(page, /Wifi nhà/)).toHaveCount(0); // a note, not a login
  await nav(page).getByRole('button', { name: /Ghi chú bảo mật/ }).click();
  await page.getByRole('button', { name: /Wifi nhà/ }).click();
  await expect(page.getByTestId('note-body')).toHaveText('secret wifi note');
  await nav(page).getByRole('button', { name: /Ngân hàng/ }).click();
  await listItem(page, /Vietcombank/).click();
  await expect(page.getByText('Ghi chú dòng 1, có dấu phẩy\ndòng 2 "trích dẫn"')).toBeVisible();
  await page.getByRole('button', { name: 'Hiện' }).click();
  await expect(page.getByTestId('password-value')).toHaveText('vcb,"pw"');
  await nav(page).getByRole('button', { name: /Yêu thích/ }).click();
  await expect(listItem(page, /GitHub/)).toBeVisible();
  await expect(listItem(page, /Gmail/)).toHaveCount(0);

  // Chrome: one new, one duplicate of the LastPass Gmail entry
  await openSettings(page);
  await importFile(page, fixture('chrome.csv'));
  await expect(page.getByText('Chrome (CSV)')).toBeVisible();
  await expect(page.getByTestId('count-import')).toHaveText('1');
  await expect(page.getByTestId('count-duplicates')).toHaveText('1');
  await page.getByRole('button', { name: 'Nhập', exact: true }).click();
  await expect(page.getByTestId('import-result')).toContainText('Đã nhập 1');

  // Re-importing the same file creates nothing
  await page.getByRole('button', { name: 'Nhập file khác' }).click(); // opens the chooser; set the file directly
  await importFile(page, fixture('lastpass.csv'));
  await expect(page.getByTestId('count-import')).toHaveText('0');
  await expect(page.getByTestId('count-duplicates')).toHaveText('6'); // 5 logins + the secure note
  await expect(page.getByText('Không có gì mới để nhập.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nhập', exact: true })).toBeDisabled();

  await nav(page).getByRole('button', { name: /Tất cả/ }).click();
  await expect(page.getByRole('region', { name: 'Tất cả' }).getByRole('button')).toHaveCount(6); // 5 logins + the secure note

  // A bad file shows a clear error
  await openSettings(page);
  await page.locator('#import-file').setInputFiles({ name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('name,url\nA,https://a.com\n') });
  await expect(page.getByText('File CSV thiếu cột bắt buộc')).toBeVisible();
});

test('export encrypted and plain, then restore into a fresh vault', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await openSettings(page);
  await importFile(page, fixture('lastpass.csv'));
  await page.getByRole('button', { name: 'Nhập', exact: true }).click();
  await expect(page.getByTestId('import-result')).toContainText('Đã nhập 5');

  // Encrypted export
  await page.getByLabel('Mật khẩu cho file', { exact: true }).fill('short');
  await page.getByLabel('Nhập lại mật khẩu cho file').fill('short');
  await page.getByRole('button', { name: 'Xuất file' }).click();
  await expect(page.getByText('Tối thiểu 12 ký tự.')).toBeVisible();
  await page.getByLabel('Mật khẩu cho file', { exact: true }).fill('backup password 42');
  await page.getByLabel('Nhập lại mật khẩu cho file').fill('backup password 42');
  const encDl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất file' }).click();
  const enc = await encDl;
  expect(enc.suggestedFilename()).toMatch(/^one-last-key-export-\d{4}-\d{2}-\d{2}\.json$/);
  const encText = readFileSync((await enc.path())!, 'utf8');
  const encJson = JSON.parse(encText);
  expect(encJson).toMatchObject({ format: 'my-password-export', version: 1, encrypted: true });
  for (const secret of ['octo', 'gh-Pass#1', 'vcb,', 'Vietcombank', 'Ngân hàng', 'me@gmail.com']) expect(encText).not.toContain(secret);

  // Plain export needs the acknowledgement
  await page.getByRole('radio', { name: /JSON không mã hóa/ }).check();
  await expect(page.getByRole('button', { name: 'Xuất file' })).toBeDisabled();
  await page.getByLabel('Tôi hiểu rủi ro và muốn xuất file không mã hóa').click();
  const plainDl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất file' }).click();
  const plain = await plainDl;
  expect(plain.suggestedFilename()).toMatch(/-plain\.json$/);
  const plainJson = JSON.parse(readFileSync((await plain.path())!, 'utf8'));
  expect(plainJson.encrypted).toBe(false);
  expect(plainJson.logins).toHaveLength(4);
  expect(plainJson.logins.find((l: { name: string }) => l.name === 'Vietcombank')).toMatchObject({ password: 'vcb,"pw"', category: 'Ngân hàng' });

  // Fresh vault, then restore the encrypted file
  resetDb();
  await page.reload();
  await createVault(page);
  await openSettings(page);
  await page.locator('#import-file').setInputFiles((await enc.path())!);
  await page.getByLabel('Mật khẩu của file').fill('wrong password');
  await page.getByRole('button', { name: 'Giải mã' }).click();
  await expect(page.getByText('Sai mật khẩu file.')).toBeVisible();
  await page.getByLabel('Mật khẩu của file').fill('backup password 42');
  await page.getByRole('button', { name: 'Giải mã' }).click();
  await expect(page.getByText('One Last Key (JSON)')).toBeVisible();
  await expect(page.getByTestId('count-import')).toHaveText('4');
  await expect(page.getByTestId('new-categories')).toHaveText('Ngân hàng, Notes'); // Notes: folder of the secure note
  await page.getByRole('button', { name: 'Nhập', exact: true }).click();
  await expect(page.getByTestId('import-result')).toContainText('Đã nhập 5');
  await nav(page).getByRole('button', { name: /Ngân hàng/ }).click();
  await listItem(page, /Vietcombank/).click();
  await page.getByRole('button', { name: 'Hiện' }).click();
  await expect(page.getByTestId('password-value')).toHaveText('vcb,"pw"');
  await nav(page).getByRole('button', { name: /Yêu thích/ }).click();
  await expect(listItem(page, /GitHub/)).toBeVisible();
});

test('screenshots for visual review', async ({ browser }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  for (const [label, viewport, dark] of [
    ['desktop-light', { width: 1280, height: 800 }, false],
    ['desktop-dark', { width: 1280, height: 800 }, true],
    ['mobile-light', { width: 390, height: 844 }, false],
  ] as const) {
    resetDb();
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, colorScheme: dark ? 'dark' : 'light' });
    const page = await ctx.newPage();
    await signIn(page);
    await createVault(page);
    if (viewport.width < 768) await page.getByRole('button', { name: 'Danh mục' }).first().click();
    await openSettings(page);
    await importFile(page, fixture('lastpass.csv'));
    await page.screenshot({ path: `${dir}/${label}-import.png`, fullPage: true });
    await page.getByRole('button', { name: 'Nhập', exact: true }).click();
    await expect(page.getByTestId('import-result')).toBeVisible();
    if (viewport.width < 768) await page.getByRole('button', { name: 'Danh mục' }).first().click();
    await nav(page).getByRole('button', { name: 'Tạo mật khẩu' }).click();
    await expect(generated(page)).toBeVisible();
    await page.screenshot({ path: `${dir}/${label}-generator.png` });
    await page.keyboard.press('Escape');
    if (viewport.width < 768) await page.getByRole('button', { name: 'Danh mục' }).first().click();
    await nav(page).getByRole('button', { name: /Tất cả/ }).click();
    await page.screenshot({ path: `${dir}/${label}-vault.png` });
    await ctx.close();
  }
});
