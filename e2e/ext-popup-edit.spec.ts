import { resetDb, SITE_A } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

test.beforeEach(() => resetDb());

test('quick add with a generated password, then quick edit, from the popup', async ({ context }) => {
  const popup = await setUpExtension(context, { addItems: (web) => addLogin(web, 'Other', 'https://other.example', 'bob', 'pw') });
  await unlockPopup(popup);
  const site = await context.newPage();
  await site.goto(`${SITE_A}/login.html`);

  const p = await openPopup(context);
  await p.getByRole('button', { name: 'Thêm tài khoản' }).click();
  await expect(p.getByLabel('Tên', { exact: true })).toHaveValue('127.0.0.1');
  await expect(p.getByLabel('Địa chỉ trang')).toHaveValue(SITE_A);
  await p.getByLabel('Username').fill('carol');
  await p.getByRole('button', { name: 'Tạo mật khẩu' }).click();
  await expect(p.getByLabel('Mật khẩu', { exact: true })).toHaveValue(/^.{20}$/);
  const generated = await p.getByLabel('Mật khẩu', { exact: true }).inputValue();
  expect(generated).toHaveLength(20);
  await p.getByRole('button', { name: 'Lưu', exact: true }).click();

  const thisPage = p.locator('section').filter({ has: p.getByRole('heading', { name: /Trang này/ }) });
  await expect(thisPage.getByText('carol')).toBeVisible();
  await thisPage.getByRole('button', { name: 'Sao chép mật khẩu: 127.0.0.1' }).click();
  expect(await p.evaluate(() => navigator.clipboard.readText())).toBe(generated);

  await thisPage.getByRole('button', { name: 'Sửa: 127.0.0.1' }).click();
  await expect(p.getByLabel('Mật khẩu', { exact: true })).toHaveValue(generated);
  await p.getByLabel('Tên', { exact: true }).fill('Site A (popup)');
  await p.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(thisPage.getByText('Site A (popup)')).toBeVisible();

  // The web vault sees it
  const web = await context.newPage();
  await web.goto('/');
  await web.getByLabel('Master password').fill('correct horse battery 9');
  await web.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(web.getByRole('button', { name: /Site A \(popup\)/ })).toBeVisible();
});
