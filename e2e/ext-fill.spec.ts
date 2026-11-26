import type { Page } from '@playwright/test';
import { resetDb } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

const A = 'http://127.0.0.1:8090';
const B = 'http://localhost:8091';
const menu = (p: Page) => p.frameLocator('iframe[data-mp-menu]');

test.beforeEach(() => resetDb());

test.beforeEach(async ({ context }) => {
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Site A', A, 'alice', 'pw-A');
      await addLogin(web, 'Site A admin', A, 'admin', 'pw-admin');
      await addLogin(web, 'Secure A', 'https://127.0.0.1:8090', 'sec', 'pw-secure');
      await addLogin(web, 'Frame site', B, 'frank', 'pw-frame');
    },
  });
  await unlockPopup(popup);
  await popup.close();
});

test('fills a single-step login only after the user picks an account', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/login.html`);
  await expect(page.locator('[data-mp-icon]').first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('#user')).toHaveValue(''); // no autofill on load
  await expect(page.locator('#pass')).toHaveValue('');

  await page.locator('[data-mp-icon]').first().click();
  const items = menu(page).getByRole('button', { name: /Site A|Secure A|Frame site/ });
  await expect(items).toHaveCount(3);
  await expect(menu(page).getByText('Frame site')).toHaveCount(0);

  // The page cannot read the menu
  expect(await page.evaluate(() => (document.querySelector('iframe[data-mp-menu]') as HTMLIFrameElement).contentDocument)).toBeNull();
  expect(await page.evaluate(() => document.documentElement.innerText)).not.toContain('Site A admin');

  await menu(page).getByRole('button', { name: /Site A admin/ }).click();
  await expect(page.locator('#user')).toHaveValue('admin');
  await expect(page.locator('#pass')).toHaveValue('pw-admin');
  await expect(page.locator('iframe[data-mp-menu]')).toHaveCount(0);
});

test('https login on an http page needs a second click', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/login.html`);
  await page.locator('[data-mp-icon]').first().click();
  await menu(page).getByRole('button', { name: /Secure A/ }).click();
  await expect(menu(page).getByRole('alert')).toContainText('HTTP');
  await expect(page.locator('#pass')).toHaveValue('');
  await menu(page).getByRole('button', { name: /Secure A/ }).click();
  await expect(page.locator('#pass')).toHaveValue('pw-secure');
});

test('multi-step login fills the password on step two', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/multistep.html`);
  await page.locator('[data-mp-icon]').first().click();
  await menu(page).getByRole('button', { name: /^Site A alice/ }).click();
  await expect(page.locator('#email')).toHaveValue('alice');
  await page.locator('#next').click();
  await expect(page.locator('#pw')).toHaveValue('pw-A');
});

test('late-rendered SPA form is detected and the app sees the values', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/spa.html`);
  await expect(page.locator('#u')).toBeVisible();
  await page.locator('[data-mp-icon]').first().click();
  await menu(page).getByRole('button', { name: /^Site A alice/ }).click();
  await expect(page.locator('#state')).toHaveText('{"user":"alice","passLength":4}');
});

test('cross-origin iframe lists only its own site', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/iframe-host.html`);
  const inner = page.frameLocator('#site');
  await inner.locator('[data-mp-icon]').first().click();
  const innerMenu = inner.frameLocator('iframe[data-mp-menu]');
  await expect(innerMenu.getByRole('button')).toHaveCount(2); // Frame site + close
  await expect(innerMenu.getByText('Frame site')).toBeVisible();
  await expect(innerMenu.getByText('Site A')).toHaveCount(0);
  await innerMenu.getByRole('button', { name: /Frame site/ }).click();
  await expect(inner.locator('#user')).toHaveValue('frank');
  await expect(inner.locator('#pass')).toHaveValue('pw-frame');
});

test('fields inside an open shadow root are filled', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/shadow.html`);
  await page.locator('[data-mp-icon]').first().click();
  await menu(page).getByRole('button', { name: /^Site A alice/ }).click();
  await expect(page.locator('my-login').locator('#su')).toHaveValue('alice');
  await expect(page.locator('my-login').locator('#sp')).toHaveValue('pw-A');
});

test('a page that hides or disguises the menu cannot get a click through', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/login.html`);
  await page.locator('[data-mp-icon]').first().click();
  const item = menu(page).getByRole('button', { name: /Site A admin/ });
  await expect(item).toBeEnabled();
  // The page makes the menu nearly invisible (classic clickjacking setup).
  await page.evaluate(() => {
    (document.querySelector('iframe[data-mp-menu]') as HTMLIFrameElement).style.opacity = '0.05';
  });
  await expect(item).toBeDisabled();
  await item.click({ force: true, timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(500);
  await expect(page.locator('#pass')).toHaveValue('');
  // Visible again: usable again after it has been visible for a moment.
  await page.evaluate(() => {
    (document.querySelector('iframe[data-mp-menu]') as HTMLIFrameElement).style.opacity = '1';
  });
  await expect(item).toBeEnabled();
  await item.click();
  await expect(page.locator('#pass')).toHaveValue('pw-admin');
});

test('locked vault: the menu says so and nothing is filled', async ({ context }) => {
  const popup = await openPopup(context);
  await popup.getByRole('button', { name: 'Khóa' }).click();
  const page = await context.newPage();
  await page.goto(`${A}/login.html`);
  await page.locator('[data-mp-icon]').first().click();
  await expect(menu(page).getByText('Kho đang khóa')).toBeVisible();
  await expect(page.locator('#pass')).toHaveValue('');
});
