import type { BrowserContext, Page } from '@playwright/test';
import { resetDb, SITE_A, SITE_A_HOST } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

const A = SITE_A;
const bar = (p: Page) => p.frameLocator('iframe[data-mp-savebar]');

test.beforeEach(() => resetDb());
test.beforeEach(async ({ context }) => {
  const popup = await setUpExtension(context, { addItems: (web) => addLogin(web, 'Site A', A, 'alice', 'pw-A') });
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

async function passwordInPopup(context: BrowserContext, search: string) {
  const popup = await openPopup(context);
  await popup.getByRole('searchbox').fill(search);
  await popup.getByRole('button', { name: new RegExp(`^Sao chép mật khẩu`) }).first().click();
  // The copy is asynchronous: wait for it rather than read the clipboard at once.
  let v = '';
  await expect.poll(async () => (v = await popup.evaluate(() => navigator.clipboard.readText()))).not.toBe('');
  await popup.close();
  return v;
}

test('offers to save a new login after submit and saves it', async ({ context }) => {
  const page = await submitLogin(context, 'newuser', 'new-pass-1');
  await expect(bar(page).getByText(`Lưu tài khoản cho ${SITE_A_HOST}?`)).toBeVisible();
  await expect(bar(page).getByLabel('Username')).toHaveValue('newuser'); // editable since the extension redesign
  await bar(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.locator('iframe[data-mp-savebar]')).toHaveCount(0);
  expect(await passwordInPopup(context, 'newuser')).toBe('new-pass-1');
});

test('offers to update when the password changed', async ({ context }) => {
  const page = await submitLogin(context, 'alice', 'pw-A-changed');
  await expect(bar(page).getByText(`Cập nhật mật khẩu cho ${SITE_A_HOST}?`)).toBeVisible();
  await bar(page).getByRole('button', { name: 'Cập nhật' }).click();
  await expect(page.locator('iframe[data-mp-savebar]')).toHaveCount(0);
  expect(await passwordInPopup(context, 'alice')).toBe('pw-A-changed');
});

test('same credentials as saved: no prompt', async ({ context }) => {
  const page = await submitLogin(context, 'alice', 'pw-A');
  await page.waitForTimeout(1500);
  await expect(page.locator('iframe[data-mp-savebar]')).toHaveCount(0);
});

test('"never for this site" stops further prompts', async ({ context }) => {
  const page = await submitLogin(context, 'someone', 'pw-1');
  await bar(page).getByRole('button', { name: 'Không bao giờ với trang này' }).click();
  await expect(page.locator('iframe[data-mp-savebar]')).toHaveCount(0);
  const again = await submitLogin(context, 'someone-else', 'pw-2');
  await again.waitForTimeout(1500);
  await expect(again.locator('iframe[data-mp-savebar]')).toHaveCount(0);
});

test('generates a password on a sign-up form and saves it after submit', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/signup.html`);
  await page.locator('#email').fill('fresh@example.com');
  await page.locator('[data-mp-icon]').nth(1).click(); // icon on the new-password field
  const menu = page.frameLocator('iframe[data-mp-menu]');
  await menu.getByRole('button', { name: 'Tạo mật khẩu mạnh' }).click();
  const generated = (await menu.getByTestId('inpage-generated').textContent())!;
  expect(generated).toHaveLength(20);
  await menu.getByRole('button', { name: 'Dùng mật khẩu này' }).click();
  await expect(page.locator('#np')).toHaveValue(generated);
  await expect(page.locator('#np2')).toHaveValue(generated);
  await page.locator('#submit').click();
  await expect(bar(page).getByText(`Lưu tài khoản cho ${SITE_A_HOST}?`)).toBeVisible();
  await bar(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.locator('iframe[data-mp-savebar]')).toHaveCount(0);
  expect(await passwordInPopup(context, 'fresh@example.com')).toBe(generated);
});

test('the menu changes the generator settings on the spot and the vault remembers them', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/signup.html`);
  await page.locator('[data-mp-icon]').nth(1).click();
  const menu = page.frameLocator('iframe[data-mp-menu]');
  await menu.getByRole('button', { name: 'Tạo mật khẩu mạnh' }).click();
  await expect(menu.getByTestId('inpage-generated')).toHaveText(/^.{20}$/);
  await menu.getByRole('button', { name: 'Tùy chọn tạo mật khẩu' }).click();
  const options = menu.getByTestId('inpage-generator-options');
  await options.getByRole('slider', { name: 'Độ dài' }).fill('12');
  await options.getByRole('button', { name: 'Ký tự đặc biệt' }).click();
  await options.getByRole('button', { name: 'Chữ hoa (A-Z)' }).click();
  await options.getByRole('button', { name: 'Chữ thường (a-z)' }).click();
  // Only digits are left, and the last kind cannot be switched off.
  await expect(options.getByRole('button', { name: 'Chữ số (0-9)' })).toBeDisabled();
  await expect(menu.getByTestId('inpage-generated')).toHaveText(/^\d{12}$/);
  await menu.getByRole('button', { name: 'Dùng mật khẩu này' }).click();
  await expect(page.locator('#np')).toHaveValue(/^\d{12}$/);

  // A menu opened later starts from the same settings: they live in the vault.
  await page.waitForTimeout(1000); // the settings are written once the changes settle
  const later = await context.newPage();
  await later.goto(`${A}/signup.html`);
  await later.locator('[data-mp-icon]').nth(1).click();
  const laterMenu = later.frameLocator('iframe[data-mp-menu]');
  await laterMenu.getByRole('button', { name: 'Tạo mật khẩu mạnh' }).click();
  await expect(laterMenu.getByTestId('inpage-generated')).toHaveText(/^\d{12}$/);
});

test("a login form's password field also offers a new password: copy it, then fill that field only", async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/login.html`);
  const menu = page.frameLocator('iframe[data-mp-menu]');
  // The username field: saved logins only.
  await page.locator('[data-mp-icon]').nth(0).click();
  await expect(menu.getByText('Site A')).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Tạo mật khẩu mạnh' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // The password field: saved logins first, then the generator.
  await page.locator('[data-mp-icon]').nth(1).click();
  await expect(menu.getByText('Site A')).toBeVisible();
  await menu.getByRole('button', { name: 'Tạo mật khẩu mạnh' }).click();
  const generated = (await menu.getByTestId('inpage-generated').textContent())!;
  expect(generated).toHaveLength(20);
  await menu.getByRole('button', { name: 'Sao chép mật khẩu' }).click();
  await expect(menu.getByRole('button', { name: 'Đã sao chép' })).toBeVisible();
  await menu.getByRole('button', { name: 'Dùng mật khẩu này' }).click();
  await expect(page.locator('#pass')).toHaveValue(generated);
  await expect(page.locator('#user')).toHaveValue('');
  await expect(page.locator('iframe[data-mp-menu]')).toHaveCount(0);
  const popup = await openPopup(context);
  expect(await popup.evaluate(() => navigator.clipboard.readText())).toBe(generated);
  await popup.close();
});

test('locked vault: the bar asks to unlock, then saves', async ({ context }) => {
  const popup = await openPopup(context);
  await popup.getByRole('button', { name: 'Khóa' }).click();
  await popup.close();
  const page = await submitLogin(context, 'late', 'late-pw');
  await expect(bar(page).getByText('Kho đang khóa')).toBeVisible();
  const p2 = await openPopup(context);
  await unlockPopup(p2);
  await p2.close();
  await bar(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.locator('iframe[data-mp-savebar]')).toHaveCount(0);
  expect(await passwordInPopup(context, 'late')).toBe('late-pw');
});

test('no icons or prompts on the web vault itself', async ({ context }) => {
  const web = await context.newPage();
  await web.goto('/');
  await expect(web.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await web.waitForTimeout(1000);
  await expect(web.locator('[data-mp-icon]')).toHaveCount(0);
});
