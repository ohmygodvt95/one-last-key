import type { Page } from '@playwright/test';
import { SITE_A, resetDb } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

test.beforeEach(() => resetDb());

const tip = (page: Page) => page.getByRole('tooltip');
const bubble = (page: Page) => page.locator('[data-radix-popper-content-wrapper]');

/** The tooltip is wholly inside the popup and the popup has not grown scrollbars because of it. */
async function expectInsidePopup(page: Page) {
  const view = page.viewportSize()!;
  const box = (await bubble(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width);
  expect(box.y + box.height).toBeLessThanOrEqual(view.height);
  const doc = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight, cw: document.documentElement.clientWidth, ch: document.documentElement.clientHeight }));
  expect(doc.w).toBeLessThanOrEqual(doc.cw);
  expect(doc.h).toBeLessThanOrEqual(doc.ch);
}

test('popup tooltips are the shared ones and never leave the 360×560 window', async ({ context }) => {
  const first = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Hộp thư Sao Mai', `${SITE_A}/login.html`, 'an.nguyen', 'Kho-Bau-Rat-Dai-4471');
    },
  });
  await unlockPopup(first);
  await first.close();
  const popup = await openPopup(context);
  await popup.setViewportSize({ width: 360, height: 560 });
  await popup.reload();
  await expect(popup.getByRole('searchbox')).toBeVisible();

  // Header, right edge.
  const lock = popup.getByRole('button', { name: 'Khóa', exact: true });
  await expect(lock).not.toHaveAttribute('title');
  await lock.hover();
  await expect(tip(popup)).toHaveText('Khóa');
  await expectInsidePopup(popup);
  await popup.getByRole('button', { name: 'Thêm tài khoản' }).hover();
  await expect(tip(popup)).toHaveText('Thêm tài khoản');
  await expectInsidePopup(popup);

  // Tabs that show only an icon say what they are; the selected one already shows its name.
  await popup.getByRole('tab', { name: 'Yêu thích' }).hover();
  await expect(tip(popup)).toHaveText('Yêu thích');
  await expectInsidePopup(popup);
  await popup.getByRole('tab', { name: 'Tất cả' }).click();
  await expect(popup.getByRole('tab', { name: 'Tất cả' })).toHaveAttribute('aria-selected', 'true');
  await popup.mouse.move(180, 300);
  await expect(tip(popup)).toHaveCount(0);
  await popup.getByRole('tab', { name: 'Tất cả' }).hover();
  await popup.waitForTimeout(700);
  await expect(tip(popup)).toHaveCount(0);

  // Row actions sit against the right edge.
  await expect(popup.getByTestId('popup-item')).toHaveCount(1);
  await popup.getByTestId('popup-item').hover();
  // The name says which item; the tooltip only what the button does.
  const rowAction = popup.getByRole('button', { name: 'Chi tiết: Hộp thư Sao Mai' });
  await rowAction.hover();
  await expect(tip(popup)).toHaveText('Chi tiết');
  await expectInsidePopup(popup);

  // Generator: the chips and the corner button, near the bottom and right edges.
  await popup.getByRole('tab', { name: 'Tạo mật khẩu' }).click();
  await expect(popup.getByTestId('popup-generator')).toBeVisible();
  await popup.getByRole('button', { name: 'Tạo lại' }).hover();
  await expect(tip(popup)).toHaveText('Tạo lại');
  await expectInsidePopup(popup);
  await popup.getByRole('button', { name: 'Lưu thành tài khoản mới' }).hover();
  await expect(tip(popup)).toHaveText('Lưu thành tài khoản mới');
  await expectInsidePopup(popup);
  await popup.getByRole('button', { name: 'Ký tự đặc biệt' }).hover();
  await expect(tip(popup)).toHaveText('Ký tự đặc biệt');
  await expectInsidePopup(popup);

  expect(await popup.locator('button[title], a[title]').count()).toBe(0);
});
