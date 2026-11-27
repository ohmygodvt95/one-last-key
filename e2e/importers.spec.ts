import { join } from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { createVault, listItem, nav, resetDb, signIn } from './helpers';

// Every fixture holds invented data only.
const fixture = (name: string) => join(import.meta.dirname, 'fixtures', name);

test.beforeEach(() => resetDb());

async function openImport(page: Page) {
  await nav(page).getByRole('button', { name: 'Cài đặt' }).click();
  await expect(page.getByRole('heading', { name: 'Cài đặt' })).toBeVisible();
}
const choose = (page: Page, file: Parameters<ReturnType<Page['locator']>['setInputFiles']>[0]) => page.locator('#import-file').setInputFiles(file);

test('Bitwarden JSON: logins, a card, a note, a profile, custom fields and the archive flag arrive intact', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await openImport(page);
  await choose(page, fixture('bitwarden.json'));
  await expect(page.getByTestId('import-preview')).toBeVisible();
  await expect(page.getByText('· Bitwarden (JSON)')).toBeVisible();
  await expect(page.getByTestId('count-import')).toHaveText('2');
  await expect(page.getByTestId('count-cards')).toHaveText('1');
  await expect(page.getByTestId('count-profiles')).toHaveText('1');
  await expect(page.getByTestId('count-notes')).toHaveText('1');
  await expect(page.getByTestId('count-unsupported')).toHaveText('1');
  await expect(page.getByTestId('new-categories')).toHaveText('Tài chính, Công việc / Dự án');
  await page.getByRole('button', { name: 'Nhập', exact: true }).click();
  await expect(page.getByTestId('import-result')).toContainText('Đã nhập 5');

  await nav(page).getByRole('button', { name: /^Tất cả/ }).click();
  await listItem(page, /Ngân hàng Sao Mai/).click();
  await expect(page.getByText('KH-7781')).toBeVisible();
  await expect(page.getByTestId('custom-hidden')).toHaveText('••••••••');
  await expect(page.getByTestId('totp-code')).toHaveText(/^\d{3} \d{3}$/);
  await expect(page.getByText('https://app.saomai.example')).toBeVisible();
  await listItem(page, /Thẻ Visa Sao Mai/).click();
  await expect(page.getByTestId('card-number')).toHaveText('•••• •••• •••• 1111');
  await expect(page.getByText('03/2031')).toBeVisible();
  await expect(listItem(page, /Nhà riêng/)).toBeVisible();
  await expect(listItem(page, /Wifi văn phòng/)).toBeVisible();

  // The item Bitwarden had archived is archived here too.
  await expect(listItem(page, /Diễn đàn/)).toHaveCount(0);
  await nav(page).getByRole('button', { name: /^Lưu trữ/ }).click();
  await expect(listItem(page, /Diễn đàn/)).toBeVisible();

  // Importing the same file again adds nothing.
  await openImport(page);
  await choose(page, fixture('bitwarden.json'));
  await expect(page.getByTestId('count-duplicates')).toHaveText('5');
  await expect(page.getByText('Không có gì mới để nhập.')).toBeVisible();
});

for (const f of [
  { file: 'bitwarden.csv', source: 'Bitwarden (CSV)', logins: '2', notes: '1', check: /Ngân hàng Sao Mai/ },
  { file: '1password.csv', source: '1Password (CSV)', logins: '2', notes: '1', check: /Ngân hàng Sao Mai/ },
  { file: 'keepass.csv', source: 'KeePass (CSV)', logins: '2', notes: '1', check: /Ngân hàng Sao Mai/ },
  { file: 'keepassxc.csv', source: 'KeePass (CSV)', logins: '3', notes: null, check: /Máy chủ thử nghiệm/ },
  { file: 'firefox.csv', source: 'Firefox (CSV)', logins: '2', notes: null, check: /ib\.saomai\.example/ },
]) {
  test(`${f.file} is recognized and imported`, async ({ page }) => {
    await signIn(page);
    await createVault(page);
    await openImport(page);
    await choose(page, fixture(f.file));
    await expect(page.getByTestId('import-preview')).toBeVisible();
    await expect(page.getByText(`· ${f.source}`)).toBeVisible();
    await expect(page.getByTestId('count-import')).toHaveText(f.logins);
    if (f.notes) await expect(page.getByTestId('count-notes')).toHaveText(f.notes);
    await page.getByRole('button', { name: 'Nhập', exact: true }).click();
    await expect(page.getByTestId('import-result')).toContainText(`Đã nhập ${Number(f.logins) + Number(f.notes ?? 0)}`);
    await nav(page).getByRole('button', { name: /^Tất cả/ }).click();
    await listItem(page, f.check).click();
    await expect(page.getByTestId('password-value')).toBeVisible();
    if (f.file === '1password.csv') {
      // Tags come along and show up in the sidebar; the archived row went to the archive.
      await expect(nav(page).getByRole('button', { name: /^Tài chính/ })).toBeVisible();
      await expect(listItem(page, /Diễn đàn/)).toHaveCount(0);
    }
  });
}

test('files that cannot be imported say why: too large, encrypted Bitwarden, broken JSON, markup stays text', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await openImport(page);

  await choose(page, { name: 'huge.csv', mimeType: 'text/csv', buffer: Buffer.alloc(10 * 1024 * 1024 + 1, 'a') });
  await expect(page.getByText('File quá lớn (tối đa 10 MB).')).toBeVisible();

  await choose(page, { name: 'bw-encrypted.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ encrypted: true, passwordProtected: true, salt: 'x', data: '2.invented' })) });
  await expect(page.getByText(/File Bitwarden này đã được mã hóa/)).toBeVisible();

  await choose(page, { name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"encrypted": false, "items": [') });
  await expect(page.getByText('File JSON bị hỏng.')).toBeVisible();

  // A name made of markup is shown as text, never run.
  let dialogs = 0;
  page.on('dialog', (d) => {
    dialogs++;
    void d.dismiss();
  });
  const evil = { encrypted: false, items: [{ type: 1, name: '<img src=x onerror=alert(1)>', login: { username: '<script>alert(2)</script>', password: 'x', uris: [{ uri: 'javascript:alert(3)' }] }, fields: [{ name: 'Link', value: 'javascript:alert(4)', type: 0 }] }] };
  await choose(page, { name: 'evil.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(evil)) });
  await expect(page.getByTestId('count-import')).toHaveText('1');
  await page.getByRole('button', { name: 'Nhập', exact: true }).click();
  await expect(page.getByTestId('import-result')).toContainText('Đã nhập 1');
  await nav(page).getByRole('button', { name: /^Tất cả/ }).click();
  await page.getByRole('region', { name: 'Tất cả' }).getByRole('button').first().click();
  await expect(page.getByRole('heading', { name: '<img src=x onerror=alert(1)>' })).toBeVisible();
  await expect(page.locator('main img[src="x"]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Mở trang' })).toHaveCount(0); // a javascript: address never becomes a link
  expect(dialogs).toBe(0);
});
