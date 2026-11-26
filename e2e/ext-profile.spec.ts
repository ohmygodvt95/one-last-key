import { resetDb } from './helpers';
import { expect, setUpExtension, test, unlockPopup } from './extension';

test.beforeEach(() => resetDb());

test('profile created in the web vault fills an address form', async ({ context }) => {
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await web.getByRole('navigation').getByRole('button', { name: /Hồ sơ điền form/ }).click();
      await expect(web.getByText('Chưa có hồ sơ nào')).toBeVisible();
      await web.getByRole('banner').getByRole('button', { name: 'Thêm' }).click();
      await web.getByLabel('Tên hồ sơ').fill('Nhà riêng');
      await web.getByLabel('Họ và tên').fill('Nguyễn Văn An');
      await web.getByLabel('Email').fill('an@example.vn');
      await web.getByLabel('Số điện thoại').fill('0912345678');
      await web.getByLabel('Địa chỉ', { exact: true }).fill('12 Lê Lợi');
      await web.getByLabel('Quận/Huyện/Thành phố').fill('Quận 1');
      await web.getByLabel('Tỉnh/Thành phố').fill('TP Hồ Chí Minh');
      await web.getByLabel('Quốc gia').fill('Viet Nam');
      await web.getByRole('button', { name: 'Lưu' }).click();
      await expect(web.getByRole('heading', { name: 'Nhà riêng' })).toBeVisible();
    },
  });
  await unlockPopup(popup);

  const page = await context.newPage();
  await page.goto('http://127.0.0.1:8090/address.html');
  await page.locator('[data-mp-icon]').first().click();
  const menu = page.frameLocator('iframe[data-mp-menu]');
  await menu.getByRole('button', { name: /Nhà riêng/ }).click();
  await expect(page.locator('#ten')).toHaveValue('An');
  await expect(page.locator('#ho')).toHaveValue('Nguyễn Văn');
  await expect(page.locator('#sdt')).toHaveValue('0912345678');
  await expect(page.locator('#mail')).toHaveValue('an@example.vn');
  await expect(page.locator('#dc')).toHaveValue('12 Lê Lợi');
  await expect(page.locator('#quan')).toHaveValue('Quận 1');
  await expect(page.locator('#tinh')).toHaveValue('TP Hồ Chí Minh');
  await expect(page.locator('#qg')).toHaveValue('VN');
});

test('trashed profile can be restored from the shared trash', async ({ page }) => {
  const { signIn, createVault } = await import('./helpers');
  await signIn(page);
  await createVault(page);
  await page.getByRole('navigation').getByRole('button', { name: /Hồ sơ điền form/ }).click();
  await page.getByRole('banner').getByRole('button', { name: 'Thêm' }).click();
  await page.getByLabel('Tên hồ sơ').fill('Công ty');
  await page.getByLabel('Công ty').fill('ACME');
  await page.getByRole('button', { name: 'Lưu' }).click();
  await page.getByRole('button', { name: 'Chuyển vào thùng rác' }).click();
  await page.getByRole('navigation').getByRole('button', { name: /Thùng rác/ }).click();
  await page.getByRole('button', { name: /Công ty/ }).first().click();
  await page.getByRole('button', { name: 'Khôi phục' }).click();
  await page.getByRole('navigation').getByRole('button', { name: /Hồ sơ điền form/ }).click();
  await expect(page.getByRole('button', { name: /Công ty/ }).first()).toBeVisible();
});
