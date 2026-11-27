import type { Page } from '@playwright/test';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';
import { MASTER, SITE_A, createVault, nav, resetDb, signIn } from './helpers';

// The end-of-phase review set: main screens in light and dark at 1280px, landing and vault at 390px.
// Visual review only: runs when SHOT_DIR is set.
const SCHEMES = ['light', 'dark'] as const;
const WIDE = { width: 1280, height: 800 };
const NARROW = { width: 390, height: 844 };

async function shots(page: Page, dir: string, name: string, opts: { fullPage?: boolean; narrow?: boolean; reload?: boolean } = {}) {
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [suffix, size] of opts.narrow ? ([['', WIDE], ['-390', NARROW]] as const) : ([['', WIDE]] as const)) {
      await page.setViewportSize(size);
      if (opts.reload) await page.reload();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(350); // let entrance animations finish
      await page.screenshot({ path: `${dir}/${name}${suffix}-${scheme}.png`, fullPage: opts.fullPage });
    }
  }
  await page.setViewportSize(WIDE);
  await page.emulateMedia({ colorScheme: 'light' });
}

test('review screenshots: web vault', async ({ browser }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  resetDb();
  const page = await (await browser.newContext({ viewport: WIDE, baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', locale: 'vi-VN' })).newPage();

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Đăng nhập' }).first()).toBeVisible();
  await shots(page, dir!, 'landing', { fullPage: true, narrow: true });

  await page.getByRole('button', { name: 'Đăng nhập' }).first().click();
  await expect(page.locator('#kc-login')).toBeVisible();
  // Keycloak picks its theme when the page loads.
  await shots(page, dir!, 'keycloak-login', { reload: true });

  await signIn(page);
  await createVault(page);
  await addLogin(page, 'Ngân hàng Vietcombank', 'https://vietcombank.com.vn', 'nguyenvanan', 'Mật-khẩu-Rất-Dài-2026!');
  await addLogin(page, 'Thư điện tử Gmail', 'https://mail.google.com', 'an.nguyen@gmail.com', 'k7#Vq9!mZ2@pLx4&Rw8t');
  await addLogin(page, 'Shopee – mua sắm', 'https://shopee.vn', '0912 345 678', 'Đặt-hàng-mỗi-ngày-88');
  await addLogin(page, 'Zalo', 'https://zalo.me', '0912 345 678', 'zalo-pw-123456');
  await addLogin(page, 'GitHub', 'https://github.com', 'an-nguyen', 'Correct-Horse-Battery-Staple-91');
  await page.getByRole('button', { name: 'Sửa' }).click();
  await page.getByLabel('Khóa 2FA (TOTP)').fill('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByTestId('totp-code')).toBeVisible();
  await shots(page, dir!, 'item-detail');

  await nav(page).getByRole('button', { name: /Tất cả/ }).click();
  await shots(page, dir!, 'vault', { narrow: true });

  await nav(page).getByRole('button', { name: 'Cài đặt' }).click();
  await expect(page.getByTestId('recovery-key').or(page.getByRole('heading', { name: 'Cài đặt' })).first()).toBeVisible();
  await shots(page, dir!, 'settings', { fullPage: true });

  await page.getByRole('button', { name: 'Khóa', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await page.getByLabel('Master password').fill(MASTER);
  await shots(page, dir!, 'unlock');
});

test('review screenshots: extension popup', async ({ context }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  resetDb();
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Trang thử A', SITE_A, 'alice', 'pw-A');
      await addLogin(web, 'Ngân hàng Vietcombank', 'https://vietcombank.com.vn', 'nguyenvanan', 'pw');
      await addLogin(web, 'Thư điện tử Gmail', 'https://mail.google.com', 'an.nguyen@gmail.com', 'pw');
      await addLogin(web, 'GitHub', 'https://github.com', 'an-nguyen', 'gh');
    },
  });
  await unlockPopup(popup);
  const site = await context.newPage();
  await site.goto(`${SITE_A}/login.html`);
  const p = await openPopup(context);
  await p.setViewportSize({ width: 360, height: 540 });
  for (const scheme of SCHEMES) {
    await p.emulateMedia({ colorScheme: scheme });
    await p.reload();
    await expect(p.getByTestId('popup-item').first()).toBeVisible();
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${dir}/popup-${scheme}.png` });
  }
  // The in-page menu, for the frame chrome.
  await site.bringToFront();
  await site.setViewportSize({ width: 900, height: 600 });
  await site.locator('[data-mp-icon]').first().click();
  await expect(site.frameLocator('iframe[data-mp-menu]').getByText('Trang thử A')).toBeVisible();
  await site.waitForTimeout(300);
  await site.screenshot({ path: `${dir}/inpage-menu-light.png` });
});
