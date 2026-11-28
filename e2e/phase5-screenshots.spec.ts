import { test as plain } from '@playwright/test';
import { MASTER, SITE_A, createVault, resetDb, signIn } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

// Phase 5 review set: the owner's logo everywhere it shows, and the static landing page.
// Visual review only: runs when SHOT_DIR is set. All data is invented.
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const WIDE = { width: 1280, height: 800 };
const NARROW = { width: 390, height: 844 };

plain('phase 5 screenshots: landing page, with and without JavaScript', async ({ browser }) => {
  const dir = process.env.SHOT_DIR;
  plain.skip(!dir, 'set SHOT_DIR to capture screenshots');
  plain.setTimeout(180_000);
  for (const scheme of ['light', 'dark'] as const) {
    for (const [name, viewport] of [['1280', WIDE], ['390', NARROW]] as const) {
      const ctx = await browser.newContext({ viewport, baseURL: BASE, colorScheme: scheme, locale: 'vi-VN', deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: `${dir}/landing-${name}-${scheme}.png`, fullPage: true });
      await ctx.close();
    }
    const noJs = await browser.newContext({ viewport: WIDE, baseURL: BASE, colorScheme: scheme, javaScriptEnabled: false, deviceScaleFactor: 1 });
    const page = await noJs.newPage();
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `${dir}/landing-nojs-1280-${scheme}.png`, fullPage: true });
    await noJs.close();
  }
  // English, and the page a returning visitor gets while the app starts (the splash).
  const en = await browser.newContext({ viewport: WIDE, baseURL: BASE, deviceScaleFactor: 1 });
  await en.addInitScript(() => localStorage.setItem('lang', 'en'));
  const enPage = await en.newPage();
  await enPage.goto('/');
  await enPage.waitForLoadState('networkidle');
  await enPage.screenshot({ path: `${dir}/landing-1280-en.png`, fullPage: true });
  await en.close();

  const back = await browser.newContext({ viewport: WIDE, baseURL: BASE, deviceScaleFactor: 1 });
  await back.addInitScript(() => localStorage.setItem('olk.session', '1'));
  await back.route(/\/src\/main\.tsx|\/assets\/index-[^/]+\.js/, () => {}); // the app never arrives: what the HTML alone shows
  const backPage = await back.newPage();
  await backPage.goto('/', { waitUntil: 'commit' });
  await backPage.waitForTimeout(800);
  await backPage.screenshot({ path: `${dir}/splash-1280-light.png` });
  await back.close();
});

plain('phase 5 screenshots: logo in the web vault (unlock, sidebar) and the Keycloak page', async ({ browser }) => {
  const dir = process.env.SHOT_DIR;
  plain.skip(!dir, 'set SHOT_DIR to capture screenshots');
  plain.setTimeout(180_000);
  resetDb();
  for (const scheme of ['light', 'dark'] as const) {
    const ctx = await browser.newContext({ viewport: WIDE, baseURL: BASE, colorScheme: scheme, locale: 'vi-VN', deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto('/');
    await page.getByRole('button', { name: 'Đăng nhập' }).first().click();
    await expect(page.locator('#username')).toBeVisible();
    await page.screenshot({ path: `${dir}/keycloak-login-${scheme}.png` });
    await page.locator('#username').fill('dev@example.com');
    await page.locator('#password').fill('devpassword');
    await page.locator('#kc-login').click();
    if (scheme === 'light') await createVault(page);
    else {
      await page.getByLabel('Master password').fill(MASTER);
      await page.getByRole('button', { name: 'Mở khóa' }).click();
    }
    await expect(page.getByRole('navigation').first()).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${dir}/vault-${scheme}.png` });
    await page.locator('aside, nav').first().screenshot({ path: `${dir}/sidebar-logo-${scheme}.png` }).catch(() => {});
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${dir}/unlock-${scheme}.png` });
    await ctx.close();
  }
});

test('phase 5 screenshots: logo in the extension (popup, field icon, menu, save bar)', async ({ context }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  test.setTimeout(240_000);
  resetDb();
  const popup = await setUpExtension(context, { addItems: async (web) => addLogin(web, { name: 'Site A', url: `${SITE_A}/login.html`, username: 'an@example.com', password: 'S3cret!pass-word' }) });
  await unlockPopup(popup);
  await popup.setViewportSize({ width: 380, height: 600 });
  for (const scheme of ['light', 'dark'] as const) {
    await popup.emulateMedia({ colorScheme: scheme });
    await popup.waitForTimeout(300);
    await popup.screenshot({ path: `${dir}/popup-${scheme}.png` });
  }
  for (const [name, file] of [['light', 'login.html'], ['dark', 'dark.html']] as const) {
    const page = await context.newPage();
    await page.setViewportSize({ width: 900, height: 600 });
    await page.goto(`${SITE_A}/${file}`);
    const icon = page.locator('[data-mp-icon]').first();
    await expect(icon).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${dir}/field-icon-${name}-page.png` });
    await page.locator('#username').click();
    await icon.click();
    await expect(page.locator('iframe[data-mp-menu]')).toBeVisible();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${dir}/inpage-menu-${name}-page.png` });
    await page.keyboard.press('Escape');
    if (name === 'light') {
      await page.locator('#username').fill('moi@example.com');
      await page.locator('#password').fill('Mot-mat-khau-moi-9!');
      await page.locator('#submit').click();
      await expect(page.locator('iframe[data-mp-savebar]')).toBeVisible();
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${dir}/save-bar.png` });
    }
    await page.close();
  }
  const p2 = await openPopup(context);
  await p2.close();
});
