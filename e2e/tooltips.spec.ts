import { type Page, expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { createVault, resetDb, signIn } from './helpers';

test.beforeEach(() => resetDb());

const tip = (page: Page) => page.getByRole('tooltip');
/** The visible bubble (the role=tooltip node is a hidden copy for screen readers). */
const bubble = (page: Page) => page.locator('[data-radix-popper-content-wrapper]');

async function expectInside(page: Page) {
  const view = page.viewportSize()!;
  const box = (await bubble(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width);
  expect(box.y + box.height).toBeLessThanOrEqual(view.height);
}

test('controls show a styled tooltip on hover and keyboard focus, with shortcuts, and keep their names', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'Hộp thư Sao Mai', 'https://mail.saomai.example', 'an.nguyen', 'Kho-Bau-Rat-Dai-4471');

  // Hover: the label, in our own bubble, not the browser's title.
  const lock = page.getByRole('button', { name: 'Khóa', exact: true });
  await expect(lock).not.toHaveAttribute('title');
  await expect(lock).toHaveAttribute('aria-label', 'Khóa');
  await lock.hover();
  await expect(tip(page)).toHaveText('Khóa');
  await expectInside(page);
  const size = await bubble(page).evaluate((el) => parseFloat(getComputedStyle(el.firstElementChild!).fontSize));
  expect(size).toBeGreaterThanOrEqual(12);

  // A shortcut rides along as key caps.
  await page.getByRole('banner').getByRole('button', { name: 'Thêm', exact: true }).hover();
  await expect(tip(page)).toContainText('Thêm mục mới');
  await expect(bubble(page).locator('kbd')).toHaveText(['N']);
  await page.getByRole('button', { name: 'Sửa', exact: true }).hover();
  await expect(tip(page)).toContainText('Sửa');
  await expect(bubble(page).locator('kbd')).toHaveText(['E']);

  // Leaving closes it.
  await page.mouse.move(640, 500);
  await expect(tip(page)).toHaveCount(0);

  // Keyboard focus shows it; Esc closes it without doing anything else.
  await page.getByRole('button', { name: /^Tài khoản:/ }).focus();
  await expect(tip(page)).toHaveCount(0); // focus moved by code is not a reason
  await page.keyboard.press('Tab');
  await expect(lock).toBeFocused();
  await expect(tip(page)).toHaveText('Khóa');
  await page.keyboard.press('Escape');
  await expect(tip(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Hộp thư Sao Mai' })).toBeVisible();

  // Row actions in the open item, and the link next to an address.
  await page.getByRole('button', { name: 'Hiện', exact: true }).hover();
  await expect(tip(page)).toHaveText('Hiện');
  await page.getByRole('link', { name: 'Mở trang' }).hover();
  await expect(tip(page)).toHaveText('Mở trang');
  await page.getByRole('button', { name: 'Tùy chọn khác' }).hover();
  await expect(tip(page)).toHaveText('Tùy chọn khác');
  // …which still opens its menu; the tooltip gets out of the way.
  await page.getByRole('button', { name: 'Tùy chọn khác' }).click();
  await expect(page.getByRole('menuitem', { name: 'Nhân bản' })).toBeVisible();
  await expect(tip(page)).toHaveCount(0);
  await page.keyboard.press('Escape');

  // No control in the vault is left with a native title.
  expect(await page.locator('button[title], a[title], input[title]').count()).toBe(0);
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toBeVisible();
  expect(await page.locator('button[title], a[title], input[title]').count()).toBe(0);
  // Every button without text has a name of its own.
  const unnamed = await page.locator('button, a[href]').evaluateAll((els) => els.filter((el) => !(el.textContent ?? '').trim() && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')).length);
  expect(unnamed).toBe(0);
});

test('a tooltip at the edge of a narrow screen stays inside it; an open tooltip does not hold Esc back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await createVault(page);

  await page.getByRole('button', { name: 'Thêm thao tác' }).hover(); // the right-most control of the header
  await expect(tip(page)).toHaveText('Thêm thao tác');
  await expectInside(page);
  await page.getByRole('button', { name: 'Danh mục', exact: true }).hover(); // the left-most
  await expect(tip(page)).toHaveText('Danh mục');
  await expectInside(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // A dialog under a showing tooltip closes with one Esc.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press('?');
  const sheet = page.getByRole('dialog', { name: 'Phím tắt' });
  await sheet.getByRole('button', { name: 'Đóng' }).hover();
  await expect(tip(page)).toHaveText('Đóng');
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(tip(page)).toHaveCount(0);
});

test('touch does not raise tooltips', async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await signIn(page);
  await createVault(page);
  await page.getByRole('button', { name: 'Sắp xếp và hiển thị' }).tap();
  await expect(page.getByRole('menuitem', { name: 'Tên (A–Z)' })).toBeVisible();
  await page.waitForTimeout(700);
  await expect(tip(page)).toHaveCount(0);
  await ctx.close();
});
