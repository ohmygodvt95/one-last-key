import { expect, test } from '@playwright/test';
import { createVault, resetDb } from './helpers';

test.beforeEach(() => resetDb());

test('landing explains the app, signs in, and the terms page is always reachable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Chiếc chìa khóa cuối cùng bạn cần.' })).toBeVisible();
  await expect(page.getByText(/Nếu quên master password/)).toBeVisible();

  await page.getByRole('link', { name: 'Điều khoản & quyền riêng tư' }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Điều khoản & quyền riêng tư' })).toBeVisible();
  await page.getByRole('link', { name: 'Quay lại' }).click();

  // The hero button leads to Keycloak's login, then into the app.
  await page.getByRole('main').getByRole('button', { name: 'Nhận chìa khóa của bạn' }).first().click();
  await page.locator('#username').fill('dev@example.com');
  await page.locator('#password').fill('devpassword');
  await page.locator('#kc-login').click();
  await createVault(page);

  // Signed in: the terms page still opens, and "/" goes back to the vault, not the landing page.
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Điều khoản & quyền riêng tư' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Chiếc chìa khóa cuối cùng bạn cần.' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible(); // locked vault after reload
});

for (const width of [1280, 1600, 390]) {
  test(`Keycloak login card uses the full column at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Đăng nhập' }).first().click();
    const card = page.locator('.pf-v5-c-login__main');
    await expect(card).toBeVisible();
    const box = (await card.boundingBox())!;
    // 28rem on wide screens (it collapsed to ~250px before), the viewport minus the gutter on phones.
    expect(box.width).toBeGreaterThanOrEqual(Math.min(448, width - 32) - 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('the landing header stays on top while scrolling, and a section link does not hide the heading under it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const header = page.getByRole('banner');
  await page.mouse.wheel(0, 2500);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000);
  expect((await header.boundingBox())!.y).toBe(0);
  await expect(header.getByRole('button', { name: 'Đăng nhập' })).toBeInViewport();

  await page.getByRole('navigation', { name: 'Các phần của trang' }).getByRole('link').nth(2).click();
  const target = page.locator(new URL(page.url()).hash || '#extension').getByRole('heading', { level: 2 }).first();
  await expect.poll(async () => (await target.boundingBox())!.y).toBeGreaterThanOrEqual((await header.boundingBox())!.height);
});
