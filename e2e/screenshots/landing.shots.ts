import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type BrowserContext, type Locator, type Page, test as base, chromium, expect } from '@playwright/test';
import { SERVER, popupUrl, unlockPopup } from '../extension';
import { createVault, listItem, nav, resetDb, signIn } from '../helpers';

/*
 * The screenshots shown on the landing page. From the repo root, with the dev stack running and
 * the extension built for e2e (see README.md, "Kiểm thử"):
 *
 *   pnpm screenshots
 *
 * It empties the app tables of the dev database, signs in as the dev user, fills a vault with the
 * invented entries of demo-vault.json and photographs the real app and extension in light and dark.
 * optimize.mjs then writes AVIF + WebP files at 1x and 2x, with their sizes in shots.json, to
 * apps/web/src/screens/shots. Landing.tsx reads that folder, so the page follows by itself.
 * Nothing here is a real brand, person or number: keep it that way when adding entries.
 */

const HERE = import.meta.dirname;
/** PNGs at 2x; optimize.mjs turns them into the files the page uses. */
const RAW = resolve(HERE, '.raw');
const EXT_PATH = resolve(HERE, '../../apps/extension/dist');
const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
/** The invented shop whose sign-in page the extension is shown on; served from demo-site.html, never from the network. */
const SHOP = 'https://hoamai.example/dang-nhap';
const SCHEMES = ['light', 'dark'] as const;
type Scheme = (typeof SCHEMES)[number];

/** Chromium with the extension, at 2 device pixels per CSS pixel so the 2x files are real. */
const toastGone = (page: Page) => expect(page.getByRole('status').filter({ hasText: /Đã lưu|Đã nhập/ })).toHaveCount(0);

const test = base.extend<{ context: BrowserContext }>({
  context: async ({}, use) => {
    const ctx = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      locale: 'vi-VN',
      headless: true,
      baseURL: BASE_URL,
      deviceScaleFactor: 2,
      viewport: { width: 1200, height: 750 },
      args: [
        `--disable-extensions-except=${EXT_PATH}`,
        `--load-extension=${EXT_PATH}`,
        // Playwright's deviceScaleFactor alone leaves the extension's own frames (the menu) at 1x.
        '--force-device-scale-factor=2',
        // Nothing here may reach production or the breach service; the latter is answered below.
        '--host-resolver-rules=MAP onelastkey.com 0.0.0.0, MAP *.onelastkey.com 0.0.0.0, MAP api.pwnedpasswords.com 0.0.0.0',
      ],
    });
    if (!ctx.serviceWorkers().length) await ctx.waitForEvent('serviceworker');
    await use(ctx);
    await ctx.close();
  },
});

/** Photographs `target` (a page, or one element of it) in both colour schemes. */
async function shoot(name: string, page: Page, target: Page | Locator = page, opts: { before?: (scheme: Scheme) => Promise<void> } = {}) {
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await opts.before?.(scheme);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await target.screenshot({ path: join(RAW, `${name}-${scheme}.png`), animations: 'disabled', caret: 'hide' });
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

/** Breach lookups answered locally: "abc123" is known (SHA-1 6367C 48DD193D56EA7B0BAAD25B19455E529F5EE), nothing else is. */
async function mockBreaches(ctx: BrowserContext) {
  await ctx.route('https://api.pwnedpasswords.com/range/*', async (route) => {
    const hit = route.request().url().endsWith('/6367C');
    await route.fulfill({ status: 200, body: `${hit ? '48DD193D56EA7B0BAAD25B19455E529F5EE:4526\r\n' : ''}00000000000000000000000000000000001:0`, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
}

async function addTags(page: Page, item: RegExp, tags: string[]) {
  await listItem(page, item).click();
  await page.getByRole('button', { name: 'Sửa' }).click();
  for (const tag of tags) {
    await page.getByLabel('Nhãn', { exact: true }).fill(tag);
    await page.getByLabel('Nhãn', { exact: true }).press('Enter');
  }
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sửa' })).toBeVisible();
}

test('landing page screenshots', async ({ context }) => {
  rmSync(RAW, { recursive: true, force: true });
  mkdirSync(RAW, { recursive: true });
  resetDb();

  // --- A vault with invented entries: imported in one go, then a few tags by hand ---------------
  const web = await context.newPage();
  await signIn(web);
  await createVault(web);
  // Only now: Keycloak's sign-in does not survive request interception in this kind of browser context.
  await mockBreaches(context);
  await context.route('https://hoamai.example/**', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(join(HERE, 'demo-site.html')) }));
  await nav(web).getByRole('button', { name: 'Cài đặt' }).click();
  await web.locator('#import-file').setInputFiles(join(HERE, 'demo-vault.json'));
  await expect(web.getByTestId('import-preview')).toBeVisible();
  await web.getByRole('button', { name: 'Nhập', exact: true }).click();
  await expect(web.getByTestId('import-result')).toContainText('Đã nhập 14');
  await nav(web).getByRole('button', { name: /^Tất cả/ }).click();
  await addTags(web, /^Email/, ['Quan trọng']);
  await addTags(web, /^Wi-Fi nhà/, ['Gia đình']);
  await addTags(web, /^Điện, nước/, ['Gia đình']);
  await addTags(web, /^Ngân hàng/, ['Quan trọng']);

  // --- Web vault: an open login with its 2FA code ------------------------------------------------
  await listItem(web, /^Email/).click();
  await expect(web.getByTestId('totp-code')).toBeVisible();
  await toastGone(web);
  await web.mouse.move(1199, 749);
  await shoot('vault', web);

  // --- Password health, with the weak, reused and leaked ones found ------------------------------
  await nav(web).getByRole('button', { name: 'Kiểm tra mật khẩu' }).click();
  await expect(web.getByTestId('health-score')).toBeVisible();
  await expect(web.getByTestId('pwned-results')).toContainText('Mạng xã hội');
  await web.mouse.move(1199, 749);
  await shoot('health', web, web.getByRole('main'));

  // --- Generator ---------------------------------------------------------------------------------
  await nav(web).getByRole('button', { name: 'Tạo mật khẩu' }).click();
  const generator = web.getByRole('dialog');
  await expect(generator).toBeVisible();
  await shoot('generator', web, generator);
  await web.keyboard.press('Escape');

  // --- Extension: connect, sign in through the web session, unlock -------------------------------
  const POPUP = { width: 360, height: 560 };
  const first = await context.newPage();
  await first.setViewportSize(POPUP);
  await first.goto(popupUrl);
  await first.getByLabel('Địa chỉ máy chủ').fill(SERVER);
  await first.getByRole('button', { name: 'Kết nối' }).click();
  const authTab = context.waitForEvent('page');
  await first.getByRole('button', { name: 'Đăng nhập' }).click();
  const tab = await authTab;
  if (!tab.isClosed()) await tab.waitForEvent('close');
  const locked = await context.newPage(); // the first popup closed itself when the sign-in started
  await locked.goto(popupUrl);
  await expect(locked.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await unlockPopup(locked);
  await locked.close();

  // --- The menu inside a sign-in field of the invented shop --------------------------------------
  const shop = await context.newPage();
  await shop.setViewportSize({ width: 720, height: 480 });
  await shop.goto(SHOP);
  await expect(shop.locator('[data-mp-icon]').first()).toBeVisible();
  await shoot('autofill', shop, shop, {
    before: async () => {
      // The menu takes its colours when it opens.
      await shop.keyboard.press('Escape');
      await shop.locator('#email').click();
      await shop.locator('[data-mp-icon]').first().click();
      await expect(shop.frameLocator('iframe[data-mp-menu]').getByText('Cửa hàng trực tuyến').first()).toBeVisible();
      await shop.mouse.move(700, 470);
    },
  });

  // --- Popup: one category of the vault, a click away from any page ---------------------------------
  await shop.keyboard.press('Escape');
  const popup = await context.newPage();
  await popup.setViewportSize(POPUP);
  await popup.goto(popupUrl);
  await expect(popup.getByTestId('popup-item').first()).toBeVisible();
  await shoot('popup', popup, popup, {
    before: async () => {
      await popup.reload(); // the popup takes its colours when it opens
      await popup.getByRole('tab', { name: 'Tất cả' }).click();
      await popup.getByRole('button', { name: /^Cá nhân/ }).click();
      await expect(popup.getByTestId('popup-item').nth(4)).toBeVisible();
      await popup.mouse.move(350, 550);
    },
  });
});
