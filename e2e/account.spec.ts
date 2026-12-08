import { expect, test } from '@playwright/test';
import { MASTER, createVault, resetDb, signIn, unlock } from './helpers';

test.beforeEach(() => resetDb());

async function openSettings(page: import('@playwright/test').Page) {
  await page.getByRole('navigation').getByRole('button', { name: 'Cài đặt' }).click();
  await expect(page.getByRole('heading', { name: 'Cài đặt' })).toBeVisible();
}

test('change master password with a new recovery key, then use both', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await openSettings(page);
  await page.getByLabel('Master password hiện tại').fill('wrong password!!');
  await page.getByLabel('Master password mới', { exact: true }).fill('a brand new master 1');
  await page.getByLabel('Nhập lại master password mới').fill('a brand new master 1');
  await page.getByRole('button', { name: 'Đổi master password' }).click();
  await expect(page.getByText('Master password hiện tại không đúng.')).toBeVisible();

  await page.getByLabel('Master password hiện tại').fill(MASTER);
  await page.getByLabel('Tạo luôn khóa khôi phục mới').click();
  await page.getByRole('button', { name: 'Đổi master password' }).click();
  await expect(page.getByText('Đã đổi master password.')).toBeVisible();
  const recoveryKey = (await page.getByTestId('new-recovery-key').textContent())!;
  expect(recoveryKey).toMatch(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await page.getByLabel('Master password').fill(MASTER);
  await page.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(page.getByText('Sai master password.')).toBeVisible();
  await page.getByLabel('Master password').fill('a brand new master 1');
  await page.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();

  // The new recovery key works
  await page.getByRole('button', { name: 'Khóa' }).click();
  await page.getByRole('button', { name: 'Quên master password?' }).click();
  await page.getByLabel('Khóa khôi phục').fill(recoveryKey);
  await page.getByLabel('Master password mới').fill('third master pass 3');
  await page.getByRole('button', { name: 'Đặt master password mới' }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
});

test('auto-lock setting is saved in the vault', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await openSettings(page);
  await page.getByLabel('Tự khóa sau khi không dùng').selectOption('60');
  await expect(page.getByText('Đã lưu. Áp dụng cho web vault; extension có thời gian riêng trong menu tài khoản của nó.')).toBeVisible();
  await page.reload();
  await unlock(page);
  await openSettings(page);
  await expect(page.getByLabel('Tự khóa sau khi không dùng')).toHaveValue('60');
});

test('delete account requires the master password and typed email', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await openSettings(page);
  // The danger zone is collapsed until asked for.
  await expect(page.getByRole('button', { name: 'Xóa vĩnh viễn tài khoản' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xóa tài khoản', exact: true }).click();
  const del = page.getByRole('button', { name: 'Xóa vĩnh viễn tài khoản' });
  await page.getByLabel('Master password', { exact: true }).last().fill(MASTER);
  await expect(del).toBeDisabled();
  await page.getByLabel('Gõ dev@example.com để xác nhận').fill('dev@example.com');
  await del.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Chiếc chìa khóa cuối cùng bạn cần.' })).toBeVisible();
  // Signing in again starts from an empty account
  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Tạo master password' })).toBeVisible();
});
