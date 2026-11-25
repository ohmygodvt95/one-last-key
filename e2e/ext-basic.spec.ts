import { resetDb } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

test.beforeEach(() => resetDb());

test('sign in through Keycloak, unlock, list and copy', async ({ context }) => {
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Site A', 'http://127.0.0.1:8090', 'alice', 'pw-A-🔐');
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
  await site.goto('http://127.0.0.1:8090/');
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
