import type { BrowserContext, Page } from '@playwright/test';
import { MASTER, resetDb, SITE_A, SITE_A_HOST } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

const A = SITE_A;
const menu = (p: Page) => p.frameLocator('iframe[data-mp-menu]');
const menuFrame = (p: Page) => p.locator('iframe[data-mp-menu]');
const active = (p: Page) => menu(p).locator('[data-active="true"]');

test.beforeEach(() => resetDb());
test.beforeEach(async ({ context }) => {
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Site A', A, 'alice', 'pw-A');
      await addLogin(web, 'Site A admin', A, 'admin', 'pw-admin');
      await addLogin(web, 'Secure A', `https://${SITE_A_HOST}`, 'sec', 'pw-secure');
      await addLogin(web, 'Other', 'https://other.example', 'bob', 'pw-other');
    },
  });
  await unlockPopup(popup);
  await popup.close();
});

async function loginPage(context: BrowserContext, path = 'login.html') {
  const page = await context.newPage();
  await page.goto(`${A}/${path}`);
  await expect(page.locator('[data-mp-icon]').first()).toBeVisible();
  return page;
}

test('popup by keyboard: type to filter, arrows to move, Enter copies or fills', async ({ context }) => {
  const site = await loginPage(context);
  const p = await openPopup(context);
  const search = p.getByRole('searchbox');
  await expect(search).toBeFocused();
  const row = (name: string) => p.getByTestId('popup-item').filter({ hasText: name }).getByRole('button').first();

  // The page's logins come first and the first one is ready for Enter.
  await expect(p.getByTestId('popup-item')).toHaveCount(3);
  await expect(row('Site A')).toHaveAttribute('data-active', 'true');
  await p.keyboard.press('ArrowDown');
  await expect(row('Site A admin')).toHaveAttribute('data-active', 'true');
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('ArrowUp'); // wraps to the last row
  await expect(row('Secure A')).toHaveAttribute('data-active', 'true');

  // Typing filters the whole vault; a login for another site is copied, not filled.
  await p.keyboard.type('bob');
  await expect(p.getByTestId('popup-item')).toHaveCount(1);
  await expect(row('Other')).toHaveAccessibleName('Sao chép mật khẩu: Other');
  await p.keyboard.press('Enter');
  await expect(p.getByRole('status')).toContainText('Đã sao chép');
  expect(await p.evaluate(() => navigator.clipboard.readText())).toBe('pw-other');

  // Arrow right opens the item, Esc comes back; Esc again clears the search without closing the popup.
  await p.keyboard.press('ArrowRight');
  await expect(p.getByRole('heading', { name: 'Other' })).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(search).toHaveValue('bob');
  await p.keyboard.press('Escape');
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();

  // An https login on this http page is never filled from the popup: its row copies.
  await expect(row('Secure A')).toHaveAccessibleName('Sao chép mật khẩu: Secure A');

  // A login of the page is filled, and the popup gets out of the way.
  await p.keyboard.type('admin');
  await expect(row('Site A admin')).toHaveAccessibleName('Điền vào trang: Site A admin');
  const closed = p.waitForEvent('close');
  await p.keyboard.press('Enter');
  await closed;
  await expect(site.locator('#user')).toHaveValue('admin');
  await expect(site.locator('#pass')).toHaveValue('pw-admin');
});

test('in-page menu by keyboard: ArrowDown opens it, arrows move, Enter fills, focus stays in the field', async ({ context }) => {
  const page = await loginPage(context);
  await page.locator('#user').focus();
  await page.waitForTimeout(400);
  await expect(menuFrame(page)).toHaveCount(0); // focusing a field opens nothing

  await page.keyboard.press('ArrowDown');
  await expect(active(page)).toHaveAccessibleName(/^Site A alice/); // first item is highlighted
  await expect(active(page)).toBeEnabled(); // armed
  await page.keyboard.press('ArrowDown');
  await expect(active(page)).toHaveAccessibleName(/^Site A admin/);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('user');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp'); // wraps
  await expect(active(page)).toHaveAccessibleName(/^Secure A/);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(active(page)).toHaveAccessibleName(/^Site A admin/);
  await page.keyboard.press('Enter');
  await expect(page.locator('#user')).toHaveValue('admin');
  await expect(page.locator('#pass')).toHaveValue('pw-admin');
  await expect(menuFrame(page)).toHaveCount(0);
  // Enter went to the menu, not to the form.
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
});

test('Esc closes the menu; typing closes it and Enter then belongs to the form', async ({ context }) => {
  const page = await loginPage(context);
  await page.locator('#user').focus();
  await page.keyboard.press('ArrowDown');
  await expect(active(page)).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(menuFrame(page)).toHaveCount(0);

  await page.keyboard.press('ArrowDown');
  await expect(active(page)).toBeEnabled();
  await page.keyboard.type('me');
  await expect(menuFrame(page)).toHaveCount(0);
  await expect(page.locator('#user')).toHaveValue('me');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Đã đăng nhập' })).toBeVisible(); // the form was submitted
});

test('a page script cannot drive the menu: forged keys and forged frame messages do nothing', async ({ context }) => {
  const page = await loginPage(context);
  await page.locator('#user').focus();
  const forge = (key: string) =>
    page.evaluate((k) => {
      const el = document.getElementById('user')!;
      for (const type of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(type, { key: k, code: k, bubbles: true, cancelable: true, composed: true }));
    }, key);

  // Forged ArrowDown does not open the menu.
  await forge('ArrowDown');
  await page.waitForTimeout(700);
  await expect(menuFrame(page)).toHaveCount(0);

  // With the menu really open and armed, forged keys and forged window messages do not pick anything.
  await page.keyboard.press('ArrowDown');
  await expect(active(page)).toBeEnabled();
  await forge('Enter');
  await forge('ArrowDown');
  await page.evaluate(() => {
    const frame = document.querySelector('iframe[data-mp-menu]') as HTMLIFrameElement;
    for (const key of ['enter', 'Enter', 'down']) {
      for (const type of ['menu:key', 'mp-key', 'key']) frame.contentWindow!.postMessage({ type, key, token: new URL(frame.src).searchParams.get('token') }, '*');
    }
  });
  await page.waitForTimeout(700);
  await expect(page.locator('#user')).toHaveValue('');
  await expect(page.locator('#pass')).toHaveValue('');
  await expect(active(page)).toHaveAccessibleName(/^Site A alice/); // the highlight did not move either

  // The real key still works.
  await page.keyboard.press('Enter');
  await expect(page.locator('#pass')).toHaveValue('pw-A');
});

test('keyboard Enter obeys the visibility guard and the second confirmation on http', async ({ context }) => {
  const page = await loginPage(context);
  await page.locator('#user').focus();
  await page.keyboard.press('ArrowDown');
  await expect(active(page)).toBeEnabled();

  // The page fades the menu: Enter must not fill while it is not plainly visible.
  await menuFrame(page).evaluate((el) => ((el as HTMLElement).style.opacity = '0.05'));
  await expect(active(page)).toBeDisabled();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  await expect(page.locator('#pass')).toHaveValue('');
  await expect(menu(page).getByText('Menu đang bị che')).toBeVisible({ timeout: 5000 });
  await menuFrame(page).evaluate((el) => ((el as HTMLElement).style.opacity = '1'));
  await expect(active(page)).toBeEnabled();

  // https login on this http page: the first Enter warns, the second fills.
  await page.keyboard.press('ArrowUp');
  await expect(active(page)).toHaveAccessibleName(/^Secure A/);
  await page.keyboard.press('Enter');
  await expect(menu(page).getByRole('alert')).toContainText('HTTP');
  await expect(page.locator('#pass')).toHaveValue('');
  await page.keyboard.press('Enter');
  await expect(page.locator('#pass')).toHaveValue('pw-secure');
});

test('the menu shows that it is arming instead of ignoring an early click', async ({ context }) => {
  const page = await loginPage(context);
  await page.locator('#user').focus();
  await page.keyboard.press('ArrowDown');
  // Keep it from arming, as a page that covers it would.
  await menuFrame(page).evaluate((el) => ((el as HTMLElement).style.opacity = '0.9'));
  await expect(menu(page).getByText(/Đang kích hoạt|Menu đang bị che/)).toBeVisible();
  await menu(page).getByText('Site A admin').click({ force: true });
  await page.waitForTimeout(300);
  await expect(page.locator('#pass')).toHaveValue('');
  await menuFrame(page).evaluate((el) => ((el as HTMLElement).style.opacity = '1'));
  await expect(menu(page).getByText('chọn')).toBeVisible(); // the key hints replace the notice once armed
});

test('the menu flips above a field at the bottom of the window', async ({ context }) => {
  const page = await context.newPage();
  await page.setViewportSize({ width: 900, height: 600 });
  await page.goto(`${A}/low.html`);
  await page.locator('#pass').focus();
  await page.keyboard.press('ArrowDown');
  await expect(active(page)).toBeEnabled();
  await expect(menuFrame(page)).toHaveAttribute('data-mp-side', 'above');
  const frame = (await menuFrame(page).boundingBox())!;
  const field = (await page.locator('#pass').boundingBox())!;
  expect(frame.y + frame.height).toBeLessThanOrEqual(field.y);
  expect(frame.y).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('#pass')).toHaveValue('pw-A');

  // With room below it stays below.
  const top = await loginPage(context);
  await top.locator('#user').focus();
  await top.keyboard.press('ArrowDown');
  await expect(menuFrame(top)).toHaveAttribute('data-mp-side', 'below');
});

test('locked vault: the master password is typed in the menu, which then fills from the keyboard', async ({ context }) => {
  const popup = await openPopup(context);
  await popup.getByRole('button', { name: 'Khóa' }).click();
  await popup.close();
  const page = await loginPage(context);
  await page.locator('#user').focus();
  await page.keyboard.press('ArrowDown');
  await expect(menu(page).getByText('Kho đang khóa')).toBeVisible();
  const field = menu(page).getByLabel('Master password');
  await expect(field).toBeVisible();
  // Opening the menu does not take the keyboard away from the page.
  await expect(page.locator('#user')).toBeFocused();

  // Enter moves the keyboard into the menu's own field (the extension's frame, not the page).
  await expect(menu(page).getByText('mở khóa', { exact: true })).toBeVisible(); // armed: the footer shows the Enter hint
  await page.keyboard.press('Enter');
  await expect(field).toBeFocused();
  await page.keyboard.type('not the password');
  await page.keyboard.press('Enter');
  await expect(menu(page).getByText('Sai master password.')).toBeVisible();
  await expect(page.locator('#user')).toHaveValue('');
  await expect(page.locator('#pass')).toHaveValue('');

  await field.fill(MASTER);
  await page.keyboard.press('Enter');
  // The same menu now lists the logins, and the keys still drive it although the focus is inside it.
  await expect(active(page)).toContainText('Site A');
  await page.keyboard.press('ArrowDown');
  await expect(active(page)).toContainText('Site A admin');
  await page.keyboard.press('Enter');
  await expect(page.locator('#pass')).toHaveValue('pw-admin');
  await expect(page.locator('iframe[data-mp-menu]')).toHaveCount(0);
  // The keyboard is back in the page, on the field filled last, as after any fill.
  await expect(page.locator('#pass')).toBeFocused();
});

test('locked vault: the menu can still send the person to the extension window to unlock', async ({ context }) => {
  const popup = await openPopup(context);
  await popup.getByRole('button', { name: 'Khóa' }).click();
  await popup.close();
  const page = await loginPage(context);
  await page.locator('[data-mp-icon]').first().click();
  const popups = () => context.serviceWorkers()[0]!.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ['POPUP' as chrome.runtime.ContextType] })).length);
  expect(await popups()).toBe(0);
  await menu(page).getByRole('button', { name: 'Mở khóa trong cửa sổ One Last Key' }).click();
  await expect.poll(popups).toBe(1);

  // Playwright cannot type into the toolbar popup itself; unlock through the same page opened as a tab.
  const ext = await openPopup(context);
  await unlockPopup(ext);
  await ext.close();
  // The menu that stayed open on the page now lists the logins by itself.
  await page.bringToFront();
  await menu(page).getByRole('button', { name: /^Site A alice/ }).click();
  await expect(page.locator('#pass')).toHaveValue('pw-A');
});

test('Esc closes a menu that has the keyboard, and gives it back to the field', async ({ context }) => {
  const popup = await openPopup(context);
  await popup.getByRole('button', { name: 'Khóa' }).click();
  await popup.close();
  const page = await loginPage(context);
  await page.locator('#user').focus();
  await page.keyboard.press('ArrowDown');
  await menu(page).getByLabel('Master password').click();
  await expect(menu(page).getByLabel('Master password')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('iframe[data-mp-menu]')).toHaveCount(0);
  await expect(page.locator('#user')).toBeFocused();
});

test('the fill command opens the menu for the focused field', async ({ context }) => {
  const page = await loginPage(context);
  await page.locator('#pass').focus();
  const sw = context.serviceWorkers()[0]!;
  // What the "open-menu" command does (Playwright cannot press browser-level shortcuts).
  await sw.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url });
    await chrome.tabs.sendMessage(tab!.id!, { type: 'openMenu' }, { frameId: 0 });
  }, `${A}/*`);
  await expect(active(page)).toBeEnabled();
  const frame = (await menuFrame(page).boundingBox())!;
  const field = (await page.locator('#pass').boundingBox())!;
  expect(Math.abs(frame.y - (field.y + field.height))).toBeLessThan(12); // anchored to the focused field
});

test('the field icon keeps clear of the site\'s own show-password button', async ({ context }) => {
  const page = await loginPage(context, 'toggle.html');
  await expect(page.locator('[data-mp-icon]')).toHaveCount(2);
  const eye = (await page.locator('#eye').boundingBox())!;
  const pass = (await page.locator('#pass').boundingBox())!;
  const icons = await page.locator('[data-mp-icon]').all();
  const boxes = await Promise.all(icons.map(async (i) => (await i.boundingBox())!));
  const mine = boxes.find((b) => Math.abs(b.y + b.height / 2 - (pass.y + pass.height / 2)) < 6)!;
  expect(mine.x + mine.width).toBeLessThanOrEqual(eye.x); // left of the eye, not on it
  expect(mine.x).toBeGreaterThan(pass.x);
  // Both stay usable.
  await page.locator('#eye').click();
  await expect(page.locator('#pass')).toHaveAttribute('type', 'text');
});
