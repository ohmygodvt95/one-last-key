import { expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { createVault, resetDb, signIn, moveToTrash } from './helpers';

test.beforeEach(() => resetDb());

test('secure notes: create, search, edit, trash and restore', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await page.getByRole('navigation').getByRole('button', { name: /Ghi chú bảo mật/ }).click();
  await expect(page.getByText('Chưa có ghi chú nào')).toBeVisible();
  await page.getByRole('banner').getByRole('button', { name: 'Thêm' }).click();
  await page.getByLabel('Tiêu đề').fill('Mã khôi phục GitHub');
  await page.getByLabel('Nội dung').fill('1111-2222\n3333-4444');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByTestId('note-body')).toHaveText('1111-2222\n3333-4444');

  await page.getByLabel('Tìm theo tên, trang, username…').fill('3333');
  await expect(page.getByRole('button', { name: /Mã khôi phục GitHub/ })).toBeVisible();
  await page.getByLabel('Tìm theo tên, trang, username…').fill('');

  await page.getByRole('button', { name: 'Sửa' }).click();
  await page.getByLabel('Nội dung').fill('5555-6666');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByTestId('note-body')).toHaveText('5555-6666');

  await moveToTrash(page);
  await page.getByRole('navigation').getByRole('button', { name: /Thùng rác/ }).click();
  await page.getByRole('button', { name: /Mã khôi phục GitHub/ }).click();
  await page.getByRole('button', { name: 'Khôi phục', exact: true }).click();
  await page.getByRole('navigation').getByRole('button', { name: /Ghi chú bảo mật/ }).click();
  await expect(page.getByRole('button', { name: /Mã khôi phục GitHub/ })).toBeVisible();
});

test('changing a password keeps the old one in its history', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'Mail', 'https://mail.example', 'me', 'first-password');
  await page.getByRole('button', { name: 'Sửa' }).click();
  await page.getByLabel('Mật khẩu', { exact: true }).fill('second-password');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.getByText('Lịch sử mật khẩu (1)').click();
  const rows = page.getByTestId('password-value');
  await expect(rows).toHaveCount(2); // current + one old
  await page.getByRole('button', { name: 'Hiện' }).nth(1).click();
  await expect(rows.nth(1)).toHaveText('first-password');
});
