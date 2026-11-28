import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { skipTour } from './helpers';

// Runs against a production stack started by `KEEP=1 MP_HOME=... deploy/test/mp.test.sh`.
const url = process.env.PROD_URL;
const home = process.env.MP_HOME;
test.use({ ignoreHTTPSErrors: true });

test('production stack: first login, create vault, add, reload, unlock', async ({ page }) => {
  test.skip(!url || !home, 'set PROD_URL and MP_HOME');
  const tempPassword = readFileSync(`${home}/user-password`, 'utf8').trim();
  await page.goto(url!);
  await page.getByRole('button', { name: 'Đăng nhập' }).first().click();
  await page.locator('#username').fill('user@example.com');
  await page.locator('#password').fill(tempPassword);
  await page.locator('#kc-login').click();
  // Keycloak asks to replace the temporary password.
  await page.locator('#password-new').fill('A new login password 1!');
  await page.locator('#password-confirm').fill('A new login password 1!');
  await page.locator('[type=submit]').click();

  await expect(page.getByRole('heading', { name: 'Tạo master password' })).toBeVisible();
  await page.getByLabel('Master password', { exact: true }).fill('prod master pass 1');
  await page.getByLabel('Nhập lại master password').fill('prod master pass 1');
  await page.getByRole('button', { name: 'Tạo kho' }).click();
  await page.getByLabel('Tôi đã cất khóa khôi phục ở nơi an toàn').click();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await skipTour(page); // a new account is greeted by the guided tour

  await page.getByRole('banner').getByRole('button', { name: 'Thêm' }).click();
  await page.getByLabel('Tên', { exact: true }).fill('Prod item');
  await page.getByLabel('Username', { exact: true }).fill('me');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('prod-secret');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Prod item' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await page.getByLabel('Master password').fill('prod master pass 1');
  await page.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(page.getByRole('button', { name: /Prod item/ })).toBeVisible();
});
