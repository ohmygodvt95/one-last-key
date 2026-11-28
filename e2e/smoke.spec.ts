import { expect, test } from '@playwright/test';
import { MASTER, resetDb, moveToTrash, skipTour } from './helpers';

test.beforeEach(() => resetDb());

test('web vault: sign in, set up, add, lock, unlock, trash, restore', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Đăng nhập' }).first().click();

  // Keycloak login form
  await page.locator('#username').fill('dev@example.com');
  await page.locator('#password').fill('devpassword');
  await page.locator('#kc-login').click();

  // First run: create the master password
  await expect(page.getByRole('heading', { name: 'Tạo master password' })).toBeVisible();
  await page.getByLabel('Master password', { exact: true }).fill('short');
  await page.getByLabel('Nhập lại master password').fill('short');
  await page.getByRole('button', { name: 'Tạo kho' }).click();
  await expect(page.getByText('Tối thiểu 12 ký tự.')).toBeVisible();
  await page.getByLabel('Master password', { exact: true }).fill(MASTER);
  await page.getByLabel('Nhập lại master password').fill(MASTER);
  await page.getByRole('button', { name: 'Tạo kho' }).click();

  // Recovery key must be acknowledged
  await expect(page.getByTestId('recovery-key')).toHaveText(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/);
  await expect(page.getByRole('button', { name: 'Tiếp tục' })).toBeDisabled();
  await page.getByLabel('Tôi đã cất khóa khôi phục ở nơi an toàn').click();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await skipTour(page); // a new account is greeted by the guided tour (tour.spec.ts covers it)

  // Create a category
  await page.getByRole('button', { name: 'Quản lý danh mục' }).click();
  await page.getByLabel('Tên danh mục mới').fill('Công việc');
  await page.getByRole('button', { name: 'Thêm', exact: true }).click();
  await expect(page.getByRole('dialog').getByText('Công việc')).toBeVisible();
  await page.getByRole('button', { name: 'Đóng' }).click();

  // Add an item in that category
  await page.getByRole('button', { name: 'Thêm' }).first().click();
  await page.getByLabel('Tên', { exact: true }).fill('GitHub');
  await page.getByRole('button', { name: 'Thêm địa chỉ' }).click();
  await page.getByLabel('Địa chỉ trang 1').fill('https://github.com/login');
  await page.getByLabel('Username', { exact: true }).fill('me');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('p@ss🔐');
  await page.getByRole('combobox', { name: 'Danh mục' }).selectOption({ label: 'Công việc' });
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'GitHub' })).toBeVisible();

  // Reload: session restores silently, vault is locked
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await page.getByLabel('Master password').fill('wrong password!');
  await page.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(page.getByText('Sai master password.')).toBeVisible();
  await page.getByLabel('Master password').fill(MASTER);
  await page.getByRole('button', { name: 'Mở khóa' }).click();

  // Item is under its category and its site
  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { name: /Công việc/ }).click();
  await expect(page.getByRole('button', { name: /GitHub/ })).toBeVisible();
  await nav.getByRole('button', { name: /Trang web/ }).click();
  await page.getByRole('main').getByRole('button', { name: /github\.com/ }).click();
  await page.getByRole('button', { name: /GitHub/ }).click();

  // Password decrypts correctly
  await page.getByRole('button', { name: 'Hiện' }).click();
  await expect(page.getByTestId('password-value')).toHaveText('p@ss🔐');

  // Search folds diacritics
  await nav.getByRole('button', { name: /Tất cả/ }).click();
  await page.getByLabel('Tìm theo tên, trang, username…').fill('GITHUB');
  await expect(page.getByRole('button', { name: /GitHub/ })).toBeVisible();
  await page.getByLabel('Tìm theo tên, trang, username…').fill('');

  // Trash and restore
  await page.getByRole('button', { name: /GitHub/ }).click();
  await moveToTrash(page);
  await nav.getByRole('button', { name: /Thùng rác/ }).click();
  await page.getByRole('button', { name: /GitHub/ }).click();
  await page.getByRole('button', { name: 'Khôi phục' }).click();
  await nav.getByRole('button', { name: /Tất cả/ }).click();
  await expect(page.getByRole('button', { name: /GitHub/ })).toBeVisible();

  // Manual lock
  await page.getByRole('button', { name: 'Khóa' }).click();
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
});
