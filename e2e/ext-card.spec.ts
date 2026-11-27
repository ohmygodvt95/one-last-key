import type { BrowserContext, Page } from '@playwright/test';
import { SITE_A, resetDb } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

// Phase 3 in the extension: payment cards (popup and in-page fill), archived items, the 2FA countdown.

const A = SITE_A;
const TOTP_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const NUMBER = '4111111111111111';
const menu = (p: Page) => p.frameLocator('iframe[data-mp-menu]');
const menuFrame = (p: Page) => p.locator('iframe[data-mp-menu]');
const active = (p: Page) => menu(p).locator('[data-active="true"]');
const FIELDS = ['#cc-name', '#cc-number', '#cc-exp', '#cc-csc', '#note', '#n2', '#m2', '#y2', '#c2'];

async function addCard(web: Page) {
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
}

async function archiveOpenItem(web: Page) {
  await web.getByRole('button', { name: 'Tùy chọn khác' }).click();
  await web.getByRole('menuitem', { name: 'Lưu trữ', exact: true }).click();
  await expect(web.getByRole('status').filter({ hasText: 'Đã lưu trữ' })).toBeVisible();
}

test.beforeEach(() => resetDb());
test.beforeEach(async ({ context }) => {
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await addCard(web);
      await addLogin(web, 'Site A', A, 'alice', 'pw-A');
      await web.getByRole('button', { name: 'Sửa', exact: true }).click();
      await web.getByLabel('Khóa 2FA (TOTP)').fill(TOTP_SECRET);
      await web.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(web.getByTestId('totp-code')).toBeVisible();
      await addLogin(web, 'Site A cũ', A, 'old-alice', 'pw-old');
      await archiveOpenItem(web);
    },
  });
  await unlockPopup(popup);
  await popup.close();
});

async function checkout(context: BrowserContext) {
  const page = await context.newPage();
  await page.goto(`${A}/card.html`);
  await expect(page.locator('[data-mp-icon]').first()).toBeVisible();
  return page;
}
const values = (page: Page) => page.evaluate((ids) => ids.map((id) => (document.querySelector(id) as HTMLInputElement).value), FIELDS);
const EMPTY = FIELDS.map(() => '');

test('card menu by click: nothing on load, name and last four digits only, a second click on http, then the whole form', async ({ context }) => {
  const page = await checkout(context);
  // Nothing is filled or opened by loading or focusing.
  await page.locator('#cc-number').focus();
  await page.waitForTimeout(600);
  expect(await values(page)).toEqual(EMPTY);
  await expect(menuFrame(page)).toHaveCount(0);
  // Card inputs get the icon (lists do not); the order note does not. The masked code of the second form is not treated as a login.
  await expect(page.locator("[data-mp-icon]")).toHaveCount(6);

  await page.locator('#cc-number').click();
  await page.locator('[data-mp-icon]').nth(1).click();
  const item = menu(page).getByRole('button', { name: /Thẻ Visa Sao Mai/ });
  await expect(item).toHaveAccessibleName(/Visa •••• 1111/);
  await expect(item).toBeEnabled(); // armed after the visibility guard
  expect(await menu(page).locator('body').innerText()).not.toContain('4111');
  await expect(menu(page).getByText('Site A')).toHaveCount(0); // a card menu offers no logins

  // This test site is plain http: the first click only warns.
  await item.click();
  await expect(menu(page).getByRole('alert')).toContainText('HTTP');
  expect(await values(page)).toEqual(EMPTY);
  await item.click();
  await expect(page.locator('#cc-number')).toHaveValue(NUMBER);
  await expect(page.locator('#cc-name')).toHaveValue('NGUYEN VAN AN');
  await expect(page.locator('#cc-exp')).toHaveValue('03/31');
  await expect(page.locator('#cc-csc')).toHaveValue('737');
  await expect(menuFrame(page)).toHaveCount(0);
  // Only the form the menu was opened on; the note and the other form stay empty.
  expect((await values(page)).slice(4)).toEqual(['', '', '', '', '']);
});

test('card menu by keyboard: real keys fill (month and year lists, masked code); forged keys do nothing', async ({ context }) => {
  const page = await checkout(context);
  await page.locator('#n2').focus();
  const forge = (key: string) =>
    page.evaluate((k) => {
      const el = document.getElementById('n2')!;
      for (const type of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(type, { key: k, code: k, bubbles: true, cancelable: true, composed: true }));
    }, key);

  await forge('ArrowDown');
  await page.waitForTimeout(700);
  await expect(menuFrame(page)).toHaveCount(0);

  await page.keyboard.press('ArrowDown');
  await expect(active(page)).toHaveAccessibleName(/^Thẻ Visa Sao Mai/);
  await expect(active(page)).toBeEnabled();
  await forge('Enter');
  await forge('Enter');
  await page.evaluate(() => {
    const frame = document.querySelector('iframe[data-mp-menu]') as HTMLIFrameElement;
    for (const type of ['menu:key', 'frame:fillCard', 'fillCard']) frame.contentWindow!.postMessage({ type, key: 'enter', token: new URL(frame.src).searchParams.get('token') }, '*');
  });
  await page.waitForTimeout(700);
  expect(await values(page)).toEqual(EMPTY);
  await expect(menu(page).getByRole('alert')).toHaveCount(0); // not even the first, warning step

  await page.keyboard.press('Enter');
  await expect(menu(page).getByRole('alert')).toContainText('HTTP');
  expect(await values(page)).toEqual(EMPTY);
  // The warning made the menu taller, so the 400 ms visibility guard starts over before it accepts the confirmation.
  await expect(active(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.locator('#n2')).toHaveValue(NUMBER);
  await expect(page.locator('#m2')).toHaveValue('3');
  await expect(page.locator('#y2')).toHaveValue('31');
  await expect(page.locator('#c2')).toHaveValue('737');
  expect((await values(page)).slice(0, 5)).toEqual(['', '', '', '', '']);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('n2'); // focus stays where the person was
  // Nothing offers to save the security code as a password.
  await page.waitForTimeout(500);
  await expect(page.locator('iframe[data-mp-savebar]')).toHaveCount(0);
});

test('an archived login is not offered in the page, not counted in the badge, not listed in the popup', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/login.html`);
  await page.locator('#user').focus();
  await page.keyboard.press('ArrowDown');
  await expect(active(page)).toHaveAccessibleName(/^Site A alice/);
  await expect(menu(page).getByRole('button')).toHaveCount(2); // the one live login and Close
  await expect(menu(page).getByText('old-alice')).toHaveCount(0);
  await page.keyboard.press('Escape');

  const sw = context.serviceWorkers()[0]!;
  const badge = () =>
    sw.evaluate(async (u) => {
      const [tab] = await chrome.tabs.query({ url: u });
      return chrome.action.getBadgeText({ tabId: tab!.id! });
    }, `${A}/*`);
  await expect.poll(badge).toBe('1');

  const p = await openPopup(context);
  await expect(p.getByTestId('popup-item')).toHaveCount(1); // "this page"
  await p.getByRole('searchbox').fill('alice');
  await expect(p.getByTestId('popup-item')).toHaveCount(1);
  await expect(p.getByText('old-alice')).toHaveCount(0);
});

test('popup: a card row copies the number, its detail keeps number and code masked until asked', async ({ context }) => {
  const p = await openPopup(context);
  await p.getByRole('tab', { name: 'Tất cả' }).click();
  const row = p.locator('[data-testid="popup-item"][data-kind="card"]');
  await expect(row).toContainText('Thẻ Visa Sao Mai');
  await expect(row).toContainText('Visa •••• 1111');
  expect(await p.locator('body').innerText()).not.toContain('4111');

  await p.getByRole('searchbox').fill('sao mai');
  await expect(p.getByTestId('popup-item')).toHaveCount(1);
  await expect(row.getByRole('button').first()).toHaveAccessibleName('Sao chép số thẻ: Thẻ Visa Sao Mai');
  await p.keyboard.press('Enter');
  await expect(p.getByRole('status')).toContainText('tự xóa sau 30 giây');
  expect(await p.evaluate(() => navigator.clipboard.readText())).toBe(NUMBER);

  await p.keyboard.press('ArrowRight');
  await expect(p.getByRole('heading', { name: 'Thẻ Visa Sao Mai' })).toBeVisible();
  await expect(p.getByText('NGUYEN VAN AN')).toBeVisible();
  await expect(p.getByText('03/31')).toBeVisible();
  await expect(p.getByTestId('popup-card-number')).toHaveText('•••• •••• •••• 1111');
  await expect(p.getByTestId('popup-card-cvv')).toHaveText('•••');
  await p.getByRole('button', { name: 'Hiện số thẻ' }).click();
  await expect(p.getByTestId('popup-card-number')).toHaveText('4111 1111 1111 1111');
  await p.getByRole('button', { name: 'Hiện CVV' }).click();
  await expect(p.getByTestId('popup-card-cvv')).toHaveText('737');
  await p.getByRole('button', { name: 'Sao chép CVV: Thẻ Visa Sao Mai' }).click();
  await expect.poll(() => p.evaluate(() => navigator.clipboard.readText())).toBe('737'); // the code is fetched, then copied
  await p.keyboard.press('Escape');
  await expect(p.getByRole('searchbox')).toBeVisible();
});

test('popup: the 2FA code is shown with the seconds it has left, and copies', async ({ context }) => {
  const p = await openPopup(context);
  await p.getByRole('searchbox').fill('alice');
  await p.keyboard.press('ArrowRight');
  await expect(p.getByRole('heading', { name: 'Site A' })).toBeVisible();
  const code = p.getByTestId('popup-totp');
  await expect(code).toHaveText(/^\d{3} \d{3}$/);
  const left = async () => Number(await p.getByTestId('popup-totp-left').innerText());
  const first = await left();
  expect(first).toBeGreaterThan(0);
  expect(first).toBeLessThanOrEqual(30);
  // It counts down (or has just rolled over to a fresh 30 seconds).
  await expect.poll(left, { timeout: 5000 }).not.toBe(first);
  const later = await left();
  expect(later < first || later > 25).toBe(true);

  await p.getByRole('button', { name: 'Sao chép mã 2FA: Site A' }).click();
  await expect(p.getByRole('status')).toContainText('Đã sao chép');
  // The clipboard holds a current code: the one shown, or its successor if the period just turned.
  expect(await p.evaluate(() => navigator.clipboard.readText())).toMatch(/^\d{6}$/);
  await expect(p.getByRole('status')).toHaveCount(1); // the countdown is not a second live region
});
