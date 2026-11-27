import type { Page } from '@playwright/test';
import { SITE_A, resetDb } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

// Visual review of phase 3 in the extension (cards, 2FA countdown): runs only when SHOT_DIR is set.
const SCHEMES = ['light', 'dark'] as const;

test('phase 3 extension screenshots', async ({ context }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  resetDb();
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await web.getByRole('button', { name: 'Chọn loại mục' }).click();
      await web.getByRole('menuitem', { name: 'Thêm thẻ thanh toán' }).click();
      await web.getByLabel('Tên', { exact: true }).fill('Thẻ Visa Sao Mai');
      await web.getByLabel('Chủ thẻ').fill('NGUYEN VAN AN');
      await web.getByLabel('Số thẻ').fill('4111 1111 1111 1111');
      await web.getByLabel('Tháng hết hạn').selectOption('03');
      await web.getByLabel('Năm hết hạn').fill('2031');
      await web.getByLabel('Mã bảo mật (CVV)').fill('737');
      await web.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(web.getByRole('heading', { name: 'Thẻ Visa Sao Mai' })).toBeVisible();
      await addLogin(web, 'Hộp thư Sao Mai', 'https://mail.saomai.example', 'an.nguyen', 'Kho-Bau-Rat-Dai-4471');
      await web.getByRole('button', { name: 'Sửa', exact: true }).click();
      await web.getByLabel('Khóa 2FA (TOTP)').fill('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
      await web.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(web.getByTestId('totp-code')).toBeVisible();
      await addLogin(web, 'Diễn đàn', 'https://forum.example', 'an', 'Mot-Mat-Khau-Dai-11');
    },
  });
  await unlockPopup(popup);
  await popup.close();

  const both = async (page: Page, name: string) => {
    for (const scheme of SCHEMES) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${dir}/ext-${name}-${scheme}.png` });
    }
    await page.emulateMedia({ colorScheme: 'light' });
  };

  // Popup: the list with a card row highlighted (its secondary actions showing).
  const p = await openPopup(context);
  await p.setViewportSize({ width: 360, height: 520 });
  await p.reload();
  await p.getByRole('tab', { name: 'Tất cả' }).click();
  await expect(p.getByTestId('popup-item')).toHaveCount(3);
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowDown');
  await expect(p.locator('[data-kind="card"] [data-active="true"]')).toBeVisible();
  await both(p, 'popup-list-card');

  // Popup: card detail, number revealed.
  await p.keyboard.press('ArrowRight');
  await expect(p.getByRole('heading', { name: 'Thẻ Visa Sao Mai' })).toBeVisible();
  await both(p, 'popup-card-detail');
  await p.getByRole('button', { name: 'Hiện số thẻ' }).click();
  await expect(p.getByTestId('popup-card-number')).toHaveText('4111 1111 1111 1111');
  await both(p, 'popup-card-detail-revealed');
  await p.keyboard.press('Escape');

  // Popup: login detail with the live 2FA code and its countdown.
  await p.getByRole('searchbox').fill('hộp thư');
  await p.keyboard.press('ArrowRight');
  await expect(p.getByTestId('popup-totp')).toBeVisible();
  await both(p, 'popup-totp-countdown');

  // In-page: the card menu, then its http confirmation.
  const site = await context.newPage();
  await site.setViewportSize({ width: 900, height: 640 });
  await site.goto(`${SITE_A}/card.html`);
  await site.locator('#cc-number').focus();
  await site.keyboard.press('ArrowDown');
  const menu = site.frameLocator('iframe[data-mp-menu]');
  await expect(menu.locator('[data-active="true"]')).toBeEnabled();
  await both(site, 'inpage-card-menu');
  await site.keyboard.press('Enter');
  await expect(menu.getByRole('alert')).toBeVisible();
  await expect(menu.locator('[data-active="true"]')).toBeEnabled();
  await both(site, 'inpage-card-confirm');
  await site.keyboard.press('Enter');
  await expect(site.locator('#cc-number')).toHaveValue('4111111111111111');
  await both(site, 'inpage-card-filled');
});
