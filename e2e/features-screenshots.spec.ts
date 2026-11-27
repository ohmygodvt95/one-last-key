import { expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { createVault, resetDb, signIn } from './helpers';

// Visual review only: runs when SHOT_DIR is set.
test('feature screenshots for visual review', async ({ browser }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  resetDb();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })).newPage();
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'GitHub', 'https://github.com', 'octo', 'Correct-Horse-Battery-Staple-91');
  await addLogin(page, 'Forum cũ', 'http://forum.example', 'me', 'abc123');
  await addLogin(page, 'Mail', 'https://mail.example', 'me', 'Shared-Long-Password-7781');
  await addLogin(page, 'Shop', 'https://shop.example', 'me', 'Shared-Long-Password-7781');
  await page.getByRole('button', { name: /GitHub/ }).click();
  await page.getByRole('button', { name: 'Sửa' }).click();
  await page.getByLabel('Khóa 2FA (TOTP)').fill('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Correct-Horse-Battery-Staple-92');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.getByText('Lịch sử mật khẩu (1)').click();
  await expect(page.getByTestId('totp-code')).toBeVisible();
  await page.screenshot({ path: `${dir}/totp-history.png` });

  await page.getByRole('navigation').getByRole('button', { name: /Ghi chú bảo mật/ }).click();
  await page.getByRole('banner').getByRole('button', { name: 'Thêm' }).click();
  await page.getByLabel('Tiêu đề').fill('Wi-Fi nhà');
  await page.getByLabel('Nội dung').fill('SSID: NhaMinh\nMật khẩu: rat-kho-doan-2026');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.screenshot({ path: `${dir}/notes.png` });

  await page.getByRole('navigation').getByRole('button', { name: 'Kiểm tra mật khẩu' }).click();
  await expect(page.getByTestId('health-score')).toBeVisible();
  await page.screenshot({ path: `${dir}/health.png` });
});
