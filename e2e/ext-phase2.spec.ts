import type { BrowserContext, Page } from '@playwright/test';
import { resetDb, SITE_A, SITE_A_HOST, SITE_B } from './helpers';
import { EXT_ID, addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

const A = SITE_A;
const bar = (p: Page) => p.frameLocator('iframe[data-mp-savebar]');
const worker = (context: BrowserContext) => context.serviceWorkers()[0]!;

test.beforeEach(() => resetDb());
test.beforeEach(async ({ context }) => {
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Site A', A, 'alice', 'pw-A');
      await addLogin(web, 'Site A admin', A, 'admin', 'pw-admin');
      await addLogin(web, 'Other', 'https://other.example', 'bob', 'pw-other');
    },
  });
  await unlockPopup(popup);
  await popup.close();
});

async function submitLogin(context: BrowserContext, username: string, password: string) {
  const page = await context.newPage();
  await page.goto(`${A}/login.html`);
  await page.locator('#user').fill(username);
  await page.locator('#pass').fill(password);
  await page.locator('#submit').click();
  await expect(page.getByRole('heading', { name: 'Đã đăng nhập' })).toBeVisible();
  return page;
}

test('save bar: name and username can be edited, the password can be looked at, and saving is confirmed', async ({ context }) => {
  const page = await submitLogin(context, 'newuser', 'new-pass-1');
  await expect(bar(page).getByLabel('Tên')).toHaveValue('127.0.0.1');
  await expect(bar(page).getByLabel('Username')).toHaveValue('newuser');

  // Masked until asked for; never in the page's own DOM.
  await expect(bar(page).getByTestId('save-password')).not.toContainText('new-pass-1');
  await bar(page).getByRole('button', { name: 'Hiện mật khẩu' }).click();
  await expect(bar(page).getByTestId('save-password')).toHaveText('new-pass-1');
  expect(await page.evaluate(() => document.documentElement.innerText)).not.toContain('new-pass-1');
  await bar(page).getByRole('button', { name: 'Ẩn mật khẩu' }).click();
  await expect(bar(page).getByTestId('save-password')).not.toContainText('new-pass-1');

  await bar(page).getByLabel('Tên').fill('Cửa hàng A');
  await bar(page).getByLabel('Username').fill('newuser@shop.example');
  await bar(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(bar(page).getByRole('status')).toContainText('Đã lưu vào One Last Key');
  await expect(bar(page).getByRole('status')).toContainText('Cửa hàng A');
  await expect(page.locator('iframe[data-mp-savebar]')).toHaveCount(0); // closes by itself

  const popup = await openPopup(context);
  await popup.getByRole('searchbox').fill('Cửa hàng');
  await expect(popup.getByTestId('popup-item')).toHaveCount(1);
  await expect(popup.getByText('newuser@shop.example')).toBeVisible();
  await popup.getByRole('button', { name: 'Sao chép mật khẩu: Cửa hàng A' }).click();
  await expect(popup.getByRole('status')).toContainText('Đã sao chép');
  expect(await popup.evaluate(() => navigator.clipboard.readText())).toBe('new-pass-1');
});

test('save bar: an update shows which login it changes and confirms', async ({ context }) => {
  const page = await submitLogin(context, 'alice', 'pw-A-changed');
  await expect(bar(page).getByText(`Cập nhật mật khẩu cho ${SITE_A_HOST}?`)).toBeVisible();
  await expect(bar(page).getByText('Site A', { exact: true })).toBeVisible();
  await expect(bar(page).getByText('alice', { exact: true })).toBeVisible();
  await expect(bar(page).locator('input')).toHaveCount(0); // nothing to rename on an update
  await bar(page).getByRole('button', { name: 'Cập nhật' }).click();
  await expect(bar(page).getByRole('status')).toContainText('Đã cập nhật mật khẩu');
  await expect(page.locator('iframe[data-mp-savebar]')).toHaveCount(0);
});

test('save bar while locked: a button opens the extension to unlock', async ({ context }) => {
  const popup = await openPopup(context);
  await popup.getByRole('button', { name: 'Khóa' }).click();
  await popup.close();
  const page = await submitLogin(context, 'late', 'late-pw');
  await expect(bar(page).getByText('Kho đang khóa')).toBeVisible();
  const popups = () => worker(context).evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ['POPUP' as chrome.runtime.ContextType] })).length);
  await bar(page).getByRole('button', { name: 'Mở khóa' }).click();
  await expect.poll(popups).toBe(1); // the extension's own popup, never a password field in the page
  await expect(bar(page).locator('input')).toHaveCount(0);
  // Playwright cannot type into the toolbar popup itself; unlock through the same page opened as a tab.
  const ext = await openPopup(context);
  await unlockPopup(ext);
  await ext.close();
  await page.bringToFront();
  await expect(bar(page).getByLabel('Username')).toHaveValue('late');
  await bar(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.locator('iframe[data-mp-savebar]')).toHaveCount(0);
});

test('sign out asks first, and wipes the local copy only after confirming', async ({ context }) => {
  const p = await openPopup(context);
  await expect(p.getByTestId('popup-item').first()).toBeVisible();
  const stored = () => worker(context).evaluate(async () => Object.keys(await chrome.storage.local.get(['tokens', 'snapshot', 'account'])).sort());
  expect(await stored()).toEqual(['account', 'snapshot', 'tokens']);

  // The header keeps only Add and Lock; the rest lives in the account menu.
  await expect(p.getByRole('button', { name: 'Đăng xuất' })).toHaveCount(0);
  await expect(p.getByRole('button', { name: 'Đồng bộ' })).toHaveCount(0);
  await p.getByRole('button', { name: /^Tài khoản: dev@example\.com/ }).click();
  await expect(p.getByRole('menuitem', { name: 'Đồng bộ' })).toBeVisible();
  await expect(p.getByRole('menuitem', { name: 'Mở web vault' })).toBeVisible();
  await p.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  const dialog = p.getByRole('alertdialog');
  await expect(dialog).toContainText('Đăng xuất khỏi extension?');
  await dialog.getByRole('button', { name: 'Hủy' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(p.getByTestId('popup-item').first()).toBeVisible();
  expect(await stored()).toEqual(['account', 'snapshot', 'tokens']);

  await p.getByRole('button', { name: /^Tài khoản:/ }).click();
  await p.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(p.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
  expect(await stored()).toEqual([]);
});

test('sync from the account menu reports back', async ({ context }) => {
  const p = await openPopup(context);
  await p.getByRole('button', { name: /^Tài khoản:/ }).click();
  await p.getByRole('menuitem', { name: 'Đồng bộ' }).click();
  await expect(p.getByRole('status')).toContainText('Đã đồng bộ');
});

test('toolbar badge: counts the logins of the tab, clears on lock, sign-out and navigation', async ({ context }) => {
  const sw = worker(context);
  const site = await context.newPage();
  await site.goto(`${A}/login.html`);
  const other = await context.newPage();
  await other.goto(`${SITE_B}/login.html`);
  const badge = (url: string) =>
    sw.evaluate(async (u) => {
      const [tab] = await chrome.tabs.query({ url: u });
      return { text: await chrome.action.getBadgeText({ tabId: tab!.id! }), title: await chrome.action.getTitle({ tabId: tab!.id! }) };
    }, url);
  const text = (url: string) => badge(url).then((b) => b.text);

  await expect.poll(() => text(`${A}/*`)).toBe('2');
  await expect.poll(() => text(`${SITE_B}/*`)).toBe('');
  // Only a number: no name, username or site leaves the vault.
  expect((await badge(`${A}/*`)).title).toBe('One Last Key — 2 tài khoản cho trang này');

  // Lock: the count goes away on every tab.
  let p = await openPopup(context);
  await p.getByRole('button', { name: 'Khóa' }).click();
  await expect(p.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await expect.poll(() => text(`${A}/*`)).toBe('');
  expect((await badge(`${A}/*`)).title).toBe('One Last Key — kho đang khóa');

  // Unlock: it comes back; a login saved for the other site shows up there.
  await unlockPopup(p);
  await expect.poll(() => text(`${A}/*`)).toBe('2');
  await p.close();

  // Navigation: the same tab on another site no longer shows the old count.
  await site.goto(`${SITE_B}/login.html`);
  const texts = (url: string) => sw.evaluate(async (u) => Promise.all((await chrome.tabs.query({ url: u })).map((t) => chrome.action.getBadgeText({ tabId: t.id! }))), url);
  await expect.poll(() => texts(`${SITE_B}/*`)).toEqual(['', '']);
  expect(await texts(`${A}/*`)).toEqual([]);
  await site.goto(`${A}/login.html`);
  await expect.poll(() => text(`${A}/*`)).toBe('2');

  // Sign-out: cleared again.
  p = await openPopup(context);
  await p.getByRole('button', { name: /^Tài khoản:/ }).click();
  await p.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(p.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
  await expect.poll(() => text(`${A}/*`)).toBe('');
  expect((await badge(`${A}/*`)).title).toBe('One Last Key');
});

test('generator: the popup\'s old private settings move into the vault, and "fill on page" fills the sign-up form', async ({ context }) => {
  const site = await context.newPage();
  await site.goto(`${A}/signup.html`);
  await expect(site.locator('[data-mp-icon]').first()).toBeVisible();

  // What an earlier version of the popup left behind.
  const seed = await openPopup(context);
  await seed.evaluate(() => localStorage.setItem('mp.generator', JSON.stringify({ mode: 'words', words: { words: 6, separator: '-', capitalize: true, includeNumber: false } })));
  await seed.close();

  const p = await openPopup(context);
  await p.getByRole('tab', { name: 'Tạo mật khẩu' }).click();
  const shown = p.getByTestId('generated-password');
  await expect(shown).toHaveAttribute('aria-label', /^([A-Z][a-z]+-){5}[A-Z][a-z]+$/); // six capitalised words
  // Now in the vault's settings item, where the web vault and the in-page generator read it; the private copy is gone.
  const vaultOptions = () => p.evaluate(async () => ((await chrome.runtime.sendMessage({ type: 'generatorOptions' })) as { data: { mode: string; words: { words: number } } }).data);
  await expect.poll(async () => (await vaultOptions()).mode).toBe('words');
  expect((await vaultOptions()).words.words).toBe(6);
  await expect.poll(() => p.evaluate(() => localStorage.getItem('mp.generator'))).toBeNull();

  // A change in the popup is the vault's setting too.
  await p.getByRole('switch', { name: 'Thêm một chữ số' }).click();
  await expect.poll(async () => ((await vaultOptions()).words as unknown as { includeNumber: boolean }).includeNumber).toBe(true);
  await expect.poll(() => p.evaluate(() => localStorage.getItem('mp.generator'))).toBeNull();

  const password = (await shown.getAttribute('aria-label'))!;
  const closed = p.waitForEvent('close');
  await p.getByRole('button', { name: 'Điền vào trang' }).click();
  await closed;
  await expect(site.locator('#np')).toHaveValue(password);
  await expect(site.locator('#np2')).toHaveValue(password);
  await expect(site.locator('#email')).toHaveValue('');
});

test('a copied password is cleared from the clipboard after the popup has closed', async ({ context }) => {
  const site = await context.newPage();
  await site.goto(`${A}/login.html`);
  const p = await openPopup(context);
  await p.getByRole('button', { name: 'Sao chép mật khẩu: Site A', exact: true }).click();
  await expect(p.getByRole('status')).toContainText('tự xóa sau 30 giây');
  expect(await p.evaluate(() => navigator.clipboard.readText())).toBe('pw-A');
  const sw = worker(context);
  // Scheduled in the service worker, so it does not depend on the popup staying open.
  expect(await sw.evaluate(async () => !!(await chrome.alarms.get('clipboard-clear')))).toBe(true);
  await p.close();

  // Do not wait the 30 seconds: bring the alarm forward.
  await sw.evaluate(() => chrome.alarms.create('clipboard-clear', { when: Date.now() + 200 }));
  await site.bringToFront();
  await expect.poll(() => site.evaluate(() => navigator.clipboard.readText()), { timeout: 20_000 }).toBe('');
  // The helper document does not linger.
  await expect.poll(() => sw.evaluate(() => chrome.offscreen.hasDocument())).toBe(false);
});

test('the sign-in callback page explains a failed sign-in', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${EXT_ID}/callback.html?state=stale&error=access_denied`);
  await expect(page.getByRole('heading', { name: 'Đăng nhập chưa thành công' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Yêu cầu đăng nhập này không còn hiệu lực.');
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('vi');
});

test('in-page frames follow the colour scheme and declare their language', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/login.html`);
  await page.locator('#user').focus();
  await page.keyboard.press('ArrowDown');
  const html = page.frameLocator('iframe[data-mp-menu]').locator('html');
  await expect(html).toHaveAttribute('lang', 'vi');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html).not.toHaveClass(/dark/);
});
