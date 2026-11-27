import { expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { createVault, nav, resetDb, signIn } from './helpers';

test.beforeEach(() => resetDb());

test('quick find: Ctrl+K finds any item, runs commands and copies fields from the keyboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'GitHub', 'https://github.com', 'octo', 'gh-pass-1');
  await addLogin(page, 'Gmail', 'https://mail.google.com', 'me@gmail.com', 'gm-pass-2');
  await nav(page).getByRole('button', { name: /Ghi chú bảo mật/ }).click();
  await page.getByRole('banner').getByRole('button', { name: 'Thêm' }).click();
  await page.getByLabel('Tiêu đề').fill('Wifi nhà');
  await page.getByLabel('Nội dung').fill('SSID: NhaMinh\nmật khẩu: rất-khó-đoán');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Wifi nhà' })).toBeVisible();
  await nav(page).getByRole('button', { name: /Tất cả/ }).click();

  // Nothing typed: what was opened last, then the commands.
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Tìm nhanh' });
  const box = dialog.getByRole('combobox');
  await expect(box).toBeFocused();
  await expect(dialog.getByRole('group', { name: 'Gần đây' }).getByRole('option').first()).toContainText('Wifi nhà');
  await expect(dialog.getByRole('group', { name: 'Lệnh' }).getByRole('option', { name: /Tạo mật khẩu/ })).toBeVisible();

  // Search reaches inside a note, without accents, and says where it matched.
  await box.fill('kho-doan');
  await expect(dialog.getByRole('option')).toHaveCount(1);
  await expect(dialog.getByRole('option')).toContainText('Wifi nhà');
  await expect(dialog.getByRole('option')).toContainText('Nội dung');
  await expect(dialog.getByRole('option').locator('mark')).toHaveText('khó-đoán');

  // Enter opens the first result.
  await box.fill('git');
  await expect(dialog.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'GitHub' })).toBeVisible();

  // → lists what can be done with the item; ↓ Enter copies the password.
  await page.keyboard.press('Control+k');
  await box.fill('gmail');
  await expect(dialog.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('option')).toHaveText(['Sao chép username', 'Sao chép mật khẩu', 'Mở trang', 'Sửa']);
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Đã sao chép, tự xóa sau 30 giây' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('gm-pass-2');
  await expect(page.getByRole('heading', { name: 'GitHub' })).toBeVisible(); // copying did not navigate

  // Commands: the cheat sheet, then lock.
  await page.keyboard.press('Control+k');
  await box.fill('phim tat');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Phím tắt' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await box.fill('zzzz');
  await expect(dialog.getByText('Không có mục hay lệnh nào khớp.')).toBeVisible();
  await box.fill('khoa');
  await expect(dialog.getByRole('option', { name: /Khóa/ })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
});
