import { resolve } from 'node:path';
import { type BrowserContext, type Page, test as base, chromium, expect } from '@playwright/test';
import { MASTER, createVault, signIn } from './helpers';

export const EXT_ID = 'nppnocpnpddidnhpgpbjkmmcnmoooohk';
const EXT_PATH = resolve(import.meta.dirname, '../apps/extension/dist');
export const SERVER = process.env.E2E_API_URL ?? 'http://localhost:8080';

/** A persistent Chromium profile with the built extension loaded. */
export const test = base.extend<{ context: BrowserContext }>({
  context: async ({}, use) => {
    const ctx = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      locale: 'vi-VN',
      headless: true,
      baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
      args: [
        `--disable-extensions-except=${EXT_PATH}`,
        `--load-extension=${EXT_PATH}`,
        // Tests never talk to production, even if the extension was built with the production default server
        // (use `pnpm --filter extension build:e2e`): its hostnames resolve to nowhere in this browser.
        // The same goes for the vault's automatic breach check (api.pwnedpasswords.com).
        '--host-resolver-rules=MAP onelastkey.com 0.0.0.0, MAP *.onelastkey.com 0.0.0.0, MAP api.pwnedpasswords.com 0.0.0.0',
      ],
    });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    if (!ctx.serviceWorkers().length) await ctx.waitForEvent('serviceworker');
    await use(ctx);
    await ctx.close();
  },
});
export { expect };

export const popupUrl = `chrome-extension://${EXT_ID}/popup.html`;

export async function openPopup(context: BrowserContext): Promise<Page> {
  const p = await context.newPage();
  await p.goto(popupUrl);
  return p;
}

/** Signs in to the web vault (creating the vault), then connects and signs in the extension via SSO. */
export async function setUpExtension(context: BrowserContext, opts: { addItems?: (page: Page) => Promise<void> } = {}): Promise<Page> {
  const web = await context.newPage();
  await signIn(web);
  await createVault(web);
  if (opts.addItems) await opts.addItems(web);

  const popup = await openPopup(context);
  await popup.getByLabel('Địa chỉ máy chủ').fill(SERVER);
  await popup.getByRole('button', { name: 'Kết nối' }).click();
  const authTab = context.waitForEvent('page', { timeout: 15_000 });
  await popup.getByRole('button', { name: 'Đăng nhập' }).click();
  const tab = await authTab.catch(async (e) => {
    throw new Error(`no sign-in tab; popup shows: ${(await popup.textContent('body').catch(() => '(closed)'))?.slice(0, 300)}`, { cause: e });
  });
  // Keycloak already has a session from the web vault, so it redirects straight
  // back to callback.html, which completes sign-in and closes itself.
  if (!tab.isClosed()) {
    await tab.waitForEvent('close', { timeout: 20_000 }).catch(async (e) => {
      throw new Error(`sign-in tab stuck at ${tab.url()}: ${(await tab.textContent('body').catch(() => ''))?.slice(0, 300)}`, { cause: e });
    });
  }
  const again = await openPopup(context);
  await expect(again.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  return again;
}

export async function unlockPopup(popup: Page, password = MASTER) {
  await popup.getByLabel('Master password').fill(password);
  await popup.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(popup.getByRole('searchbox')).toBeVisible();
}

/** Adds a login through the web vault UI. */
export async function addLogin(page: Page, name: string, url: string, username: string, password: string) {
  await page.getByRole('banner').getByRole('button', { name: 'Thêm' }).click();
  await page.getByLabel('Tên', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Thêm địa chỉ' }).click();
  await page.getByLabel('Địa chỉ trang 1').fill(url);
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}
