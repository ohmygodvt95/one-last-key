import { execFileSync } from 'node:child_process';
import { type Page, expect } from '@playwright/test';

export const MASTER = 'correct horse battery 9';

/** Empties the app tables in the dev MySQL (Keycloak users are kept). */
export function resetDb() {
  execFileSync('docker', ['exec', process.env.E2E_MYSQL_CONTAINER ?? 'my-password-dev-mysql-1', 'mysql', '-uvault', '-pvault', 'vault', '-e', 'DELETE FROM vault_items; DELETE FROM users;'], { stdio: 'ignore' });
}

export async function signIn(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Đăng nhập' }).first().click();
  await page.locator('#username').fill('dev@example.com');
  await page.locator('#password').fill('devpassword');
  await page.locator('#kc-login').click();
}

/** From a signed-in "create master password" screen to an unlocked empty vault. */
export async function createVault(page: Page, password = MASTER) {
  await expect(page.getByRole('heading', { name: 'Tạo master password' })).toBeVisible();
  await page.getByLabel('Master password', { exact: true }).fill(password);
  await page.getByLabel('Nhập lại master password').fill(password);
  await page.getByRole('button', { name: 'Tạo kho' }).click();
  await page.getByLabel('Tôi đã cất khóa khôi phục ở nơi an toàn').click();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
}

export async function unlock(page: Page, password = MASTER) {
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await page.getByLabel('Master password').fill(password);
  await page.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
}

export const nav = (page: Page) => page.getByRole('navigation');
export const listItem = (page: Page, name: string | RegExp) =>
  page.getByRole('region', { name: 'Tất cả' }).getByRole('button', { name });
