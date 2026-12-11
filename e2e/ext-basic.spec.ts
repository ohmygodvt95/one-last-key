import { MASTER, resetDb, SITE_A } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

test.beforeEach(() => resetDb());

test('sign in through Keycloak, unlock, list and copy', async ({ context }) => {
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Site A', SITE_A, 'alice', 'pw-A-🔐');
      await addLogin(web, 'Other', 'https://other.example', 'bob', 'pw-other');
    },
  });

  await popup.getByLabel('Master password').fill('wrong password!');
  await popup.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(popup.getByText('Sai master password.')).toBeVisible();
  await unlockPopup(popup);
  const allSection = (p: typeof popup) => p.locator('section').filter({ has: p.getByRole('heading', { name: 'Tất cả' }) });
  await expect(allSection(popup).getByTestId('popup-item')).toHaveCount(2);

  // The last visited web page decides "This page"
  const site = await context.newPage();
  await site.goto(`${SITE_A}/`);
  const p2 = await openPopup(context);
  await expect(p2.getByRole('heading', { name: /Trang này · 127\.0\.0\.1/ })).toBeVisible();
  const thisPage = p2.locator('section').filter({ has: p2.getByRole('heading', { name: /Trang này/ }) });
  await expect(thisPage.getByTestId('popup-item')).toHaveCount(1);
  await expect(thisPage.getByText('Site A')).toBeVisible();

  await thisPage.getByRole('button', { name: 'Sao chép mật khẩu: Site A' }).click();
  await expect(p2.getByRole('status')).toContainText('Đã sao chép');
  expect(await p2.evaluate(() => navigator.clipboard.readText())).toBe('pw-A-🔐');

  // Search covers the whole vault
  await p2.getByRole('searchbox').fill('bob');
  await expect(p2.getByTestId('popup-item')).toHaveCount(1);
  await expect(p2.getByText('Other')).toBeVisible();

  // Manual lock
  await p2.getByRole('button', { name: 'Khóa' }).click();
  await expect(p2.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
});

test('the account menu sets how long this device stays unlocked, and when the key is kept on disk', async ({ context }) => {
  const popup = await setUpExtension(context);
  await unlockPopup(popup);
  const local = () => context.serviceWorkers()[0]!.evaluate(async () => chrome.storage.local.get(['lockMinutes', 'kept']) as Promise<{ lockMinutes?: number; kept?: { vaultKey: string } }>);
  // 30 days unless the person chooses otherwise: the key is kept so that a browser restart does not lock.
  expect((await local()).kept?.vaultKey).toBeTruthy();

  await popup.getByRole('button', { name: /^Tài khoản/ }).click();
  // One row with the current time; the choices open under it.
  await expect(popup.getByRole('menuitem', { name: '1 giờ', exact: true })).toHaveCount(0);
  await expect(popup.getByRole('menuitem', { name: /^Tự khóa sau/ })).toContainText('30 ngày');
  await popup.getByRole('menuitem', { name: /^Tự khóa sau/ }).click();
  await popup.getByRole('menuitem', { name: '1 giờ', exact: true }).click();
  await expect.poll(async () => (await local()).lockMinutes).toBe(60);
  // A short timeout: nothing of the key stays on disk, and the vault is still open.
  expect((await local()).kept).toBeUndefined();
  await expect(popup.getByRole('searchbox')).toBeVisible();

  // The choice survives closing the popup.
  const again = await openPopup(context);
  await again.getByRole('button', { name: /^Tài khoản/ }).click();
  await expect(again.getByRole('menuitem', { name: /^Tự khóa sau/ })).toContainText('1 giờ');
  await again.getByRole('menuitem', { name: /^Tự khóa sau/ }).click();
  await expect(again.getByRole('menuitem', { name: '1 giờ', exact: true }).locator('svg')).toBeVisible();
});

test('a language picked in the popup is used everywhere on this device, until it goes back to the browser’s', async ({ context }) => {
  const popup = await setUpExtension(context);
  await unlockPopup(popup);
  const sw = context.serviceWorkers()[0]!;
  const site = await context.newPage();
  await site.goto(`${SITE_A}/login.html`);
  const siteTab = await sw.evaluate(async () => (await chrome.tabs.query({ url: '*://*/login.html' }))[0]!.id!);

  // The browser is in Vietnamese: so is the extension until a language is picked.
  await popup.bringToFront();
  await popup.getByRole('button', { name: /^Tài khoản/ }).click();
  await expect(popup.getByRole('menuitem', { name: /^Ngôn ngữ/ })).toContainText('Theo trình duyệt');
  await popup.getByRole('menuitem', { name: /^Ngôn ngữ/ }).click();
  await popup.getByRole('menuitem', { name: 'English' }).click();
  await expect(popup.getByRole('button', { name: /^Account/ })).toBeVisible();

  // The service worker follows: the toolbar title of a locked vault is in English.
  await popup.getByRole('button', { name: 'Lock' }).first().click();
  await expect(popup.getByRole('heading', { name: 'Unlock your vault' })).toBeVisible();
  await expect.poll(() => sw.evaluate((tabId) => chrome.action.getTitle({ tabId }), siteTab)).toBe('One Last Key — vault locked');

  // Kept on this device: a new popup opens in English.
  const again = await openPopup(context);
  await expect(again.getByRole('heading', { name: 'Unlock your vault' })).toBeVisible();
  await again.getByLabel('Master password').fill(MASTER);
  await again.getByRole('button', { name: 'Unlock' }).click();
  await expect(again.getByRole('searchbox')).toBeVisible();
  await again.getByRole('button', { name: /^Account/ }).click();
  await again.getByRole('menuitem', { name: /^Language/ }).click();
  await again.getByRole('menuitem', { name: 'Same as browser' }).click();
  await expect(again.getByRole('button', { name: /^Tài khoản/ })).toBeVisible();
  expect(await sw.evaluate(async () => (await chrome.storage.local.get('lang')).lang)).toBeUndefined();
});
