import { expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { createVault, listItem, nav, resetDb, signIn, unlock } from './helpers';

test.beforeEach(() => resetDb());

test('the list and the open item are driven from the keyboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'Alpha', 'https://alpha.example', 'user-a', 'pass-a');
  await addLogin(page, 'Bravo', 'https://bravo.example', 'user-b', 'pass-b');
  await addLogin(page, 'Charlie', 'https://charlie.example', 'user-c', 'pass-c');
  await nav(page).getByRole('button', { name: /Tất cả/ }).click();
  await page.locator('body').press('ArrowDown');
  const heading = (name: string) => page.getByRole('heading', { name });

  // Arrows, Home and End move through the list; the row follows with focus.
  await expect(heading('Alpha')).toBeVisible();
  await expect(listItem(page, /Alpha/)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(heading('Bravo')).toBeVisible();
  await expect(listItem(page, /Bravo/)).toHaveAttribute('aria-current', 'true');
  await page.keyboard.press('End');
  await expect(heading('Charlie')).toBeVisible();
  await page.keyboard.press('ArrowDown'); // already at the end
  await expect(heading('Charlie')).toBeVisible();
  await page.keyboard.press('Home');
  await expect(heading('Alpha')).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await expect(heading('Alpha')).toBeVisible();

  // Copy without touching the mouse.
  await page.keyboard.press('ArrowDown');
  await expect(heading('Bravo')).toBeVisible();
  await page.keyboard.press('Control+Shift+C');
  await expect(page.getByRole('status').filter({ hasText: 'Đã sao chép, tự xóa sau 30 giây' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('pass-b');
  await page.keyboard.press('Control+Shift+U');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('user-b');

  // "e" edits the open item; keys typed in a field are just text.
  await page.keyboard.press('e');
  await expect(page.getByLabel('Tên', { exact: true })).toBeFocused();
  await expect(page.getByLabel('Tên', { exact: true })).toHaveValue('Bravo');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.type('?e');
  await expect(page.getByLabel('Tên', { exact: true })).toHaveValue('Bravo?e');
  await page.getByRole('button', { name: 'Hủy' }).click();
  await page.getByRole('button', { name: 'Bỏ thay đổi' }).click();
  await expect(heading('Bravo')).toBeVisible();

  // "/" searches (matches are highlighted); ↓ walks into the results, Enter opens the first.
  await page.keyboard.press('/');
  await page.keyboard.type('CHAR');
  await expect(listItem(page, /Charlie/).locator('mark')).toHaveText('Char');
  await expect(page.getByRole('region', { name: 'Tất cả' }).getByRole('button')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(heading('Charlie')).toBeVisible();
  await page.keyboard.press('Escape'); // clears the search
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await page.keyboard.press('ArrowDown');
  await expect(listItem(page, /Charlie/)).toBeFocused();

  // "?" shows every shortcut.
  await page.keyboard.press('?');
  const sheet = page.getByRole('dialog', { name: 'Phím tắt' });
  await expect(sheet.getByText('Tìm nhanh và chạy lệnh')).toBeVisible();
  await expect(sheet.getByText('Sao chép mật khẩu')).toBeVisible();
  await page.keyboard.press('ArrowUp'); // the list does not move behind a dialog
  await page.keyboard.press('Escape');
  await expect(heading('Charlie')).toBeVisible();
});

test('sort order and compact density are remembered on this device', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'Bravo', 'https://bravo.example', 'user-b', 'pass-b');
  await addLogin(page, 'Alpha', 'https://alpha.example', 'user-a', 'pass-a');
  await addLogin(page, 'Ánh sáng', 'https://anh.example', 'user-x', 'pass-x');
  const rows = page.getByRole('region', { name: 'Tất cả' }).getByRole('button');

  // By name: grouped under letters, accents ignored.
  await expect(rows).toHaveText([/Alpha/, /Ánh sáng/, /Bravo/]);
  await expect(page.getByRole('region', { name: 'Tất cả' })).toContainText(/^A.*B/s);
  expect((await rows.first().boundingBox())!.height).toBe(52);

  await page.getByRole('button', { name: 'Sắp xếp và hiển thị' }).click();
  await page.getByRole('menuitem', { name: 'Mới sửa' }).click();
  await expect(rows).toHaveText([/Ánh sáng/, /Alpha/, /Bravo/]);
  await page.getByRole('button', { name: 'Sắp xếp và hiển thị' }).click();
  await page.getByRole('menuitem', { name: 'Gọn' }).click();
  await expect.poll(async () => (await rows.first().boundingBox())!.height).toBe(40);

  await page.reload();
  await unlock(page);
  await expect(rows).toHaveText([/Ánh sáng/, /Alpha/, /Bravo/]);
  expect((await rows.first().boundingBox())!.height).toBe(40);
});
