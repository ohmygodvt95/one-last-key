import { expect as pwExpect, test as webTest } from '@playwright/test';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';
import { createVault, resetDb, signIn } from './helpers';

webTest('keyboard: "/" focuses search, "n" starts a new item', async ({ page }) => {
  resetDb();
  await signIn(page);
  await createVault(page);
  await page.keyboard.press('/');
  await pwExpect(page.getByRole('searchbox')).toBeFocused();
  await page.keyboard.press('Escape');
  await page.locator('body').click();
  await page.keyboard.press('n');
  await pwExpect(page.getByLabel('Tên', { exact: true })).toBeFocused();
  // Typing "n" inside a field does not trigger the shortcut
  await page.getByLabel('Tên', { exact: true }).fill('');
  await page.getByLabel('Tên', { exact: true }).pressSequentially('nnn');
  await pwExpect(page.getByLabel('Tên', { exact: true })).toHaveValue('nnn');
});

webTest('phone layout keeps the search box usable', async ({ page }) => {
  resetDb();
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await createVault(page);
  const box = await page.getByRole('searchbox').boundingBox();
  pwExpect(box!.width).toBeGreaterThan(150);
  await page.getByRole('button', { name: 'Thêm thao tác' }).click();
  await pwExpect(page.getByRole('menuitem', { name: 'Khóa' })).toBeVisible();
});

test('popup "fill" puts the login into the current page', async ({ context }) => {
  resetDb();
  const popup = await setUpExtension(context, { addItems: (web) => addLogin(web, 'Site A', 'http://127.0.0.1:8090', 'alice', 'pw-A') });
  await unlockPopup(popup);
  const site = await context.newPage();
  await site.goto('http://127.0.0.1:8090/login.html');
  await expect(site.locator('[data-mp-icon]').first()).toBeVisible();
  const p = await openPopup(context);
  await p.getByRole('button', { name: 'Điền vào trang: Site A' }).click();
  await expect(site.locator('#user')).toHaveValue('alice');
  await expect(site.locator('#pass')).toHaveValue('pw-A');
});
