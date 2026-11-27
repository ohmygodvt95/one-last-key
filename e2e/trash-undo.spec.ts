import { expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { createVault, listItem, nav, resetDb, signIn } from './helpers';

test.beforeEach(() => resetDb());

test('moving to the trash can be undone from the toast', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'GitHub', 'https://github.com', 'octo', 'gh-pass-1');
  await addLogin(page, 'Gmail', 'https://mail.google.com', 'me@gmail.com', 'gm-pass-2');
  await listItem(page, /GitHub/).click();

  await page.getByRole('button', { name: 'Chuyển vào thùng rác' }).click();
  const toast = page.getByRole('status').filter({ hasText: 'Đã chuyển vào thùng rác' });
  await expect(toast).toBeVisible();
  // Gone from the list, and nothing is left open.
  await expect(listItem(page, /GitHub/)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'GitHub' })).toHaveCount(0);
  await expect(nav(page).getByRole('button', { name: /Thùng rác/ })).toContainText('1');

  await toast.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(toast).toHaveCount(0);
  await expect(listItem(page, /GitHub/)).toBeVisible();
  await expect(nav(page).getByRole('button', { name: /Thùng rác/ })).not.toContainText('1');

  // It is the same item, intact.
  await listItem(page, /GitHub/).click();
  await page.getByRole('button', { name: 'Hiện' }).click();
  await expect(page.getByTestId('password-value')).toHaveText('gh-pass-1');

  // Without Undo it stays in the trash, from where it can be restored or deleted for good.
  await page.getByRole('button', { name: 'Chuyển vào thùng rác' }).click();
  await nav(page).getByRole('button', { name: /Thùng rác/ }).click();
  await expect(page).toHaveURL(/\/trash$/);
  await listItem(page, /GitHub/).click();
  await expect(page.getByText('Mục này đang ở thùng rác')).toBeVisible();
  await page.getByRole('button', { name: 'Khôi phục' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã khôi phục' })).toBeVisible();
  await expect(page.getByText('Thùng rác trống.')).toBeVisible();
  await nav(page).getByRole('button', { name: /Tất cả/ }).click();
  await expect(page.getByRole('region', { name: 'Tất cả' }).getByRole('button')).toHaveCount(2);
});
