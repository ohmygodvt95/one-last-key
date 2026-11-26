import { expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { createVault, resetDb, signIn } from './helpers';

test.beforeEach(() => resetDb());

test('password health finds weak and reused passwords, breach check sends only a hash prefix', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'Strong', 'https://strong.example', 'a', 'Correct-Horse-Battery-Staple-91');
  await addLogin(page, 'Weak', 'https://weak.example', 'b', 'abc123');
  await addLogin(page, 'Reuse one', 'https://r1.example', 'c', 'Shared-Long-Password-7781');
  await addLogin(page, 'Reuse two', 'https://r2.example', 'd', 'Shared-Long-Password-7781');

  await page.getByRole('navigation').getByRole('button', { name: /Ghi chú bảo mật/ }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Kiểm tra mật khẩu' }).click();
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Kiểm tra mật khẩu' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('navigation').getByRole('button', { name: /Ghi chú bảo mật/ })).not.toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('health-count-Mật khẩu yếu')).toHaveText('1');
  await expect(page.getByTestId('health-count-Mật khẩu dùng lại')).toHaveText('1');
  await expect(page.getByText('Dùng chung cho 2 tài khoản')).toBeVisible();
  await expect(page.getByTestId('health-score')).toHaveText('25');

  const prefixes: string[] = [];
  await page.route('https://api.pwnedpasswords.com/range/*', async (route) => {
    const prefix = route.request().url().split('/').pop()!;
    prefixes.push(prefix);
    // SHA-1("abc123") = 6367C 48DD193D56EA7B0BAAD25B19455E529F5EE
    const body = prefix === '6367C' ? '48DD193D56EA7B0BAAD25B19455E529F5EE:4526\r\n00000000000000000000000000000000001:0' : '00000000000000000000000000000000001:0';
    await route.fulfill({ status: 200, body, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.getByRole('button', { name: 'Kiểm tra rò rỉ' }).click();
  await expect(page.getByTestId('pwned-results')).toContainText('Weak');
  await expect(page.getByTestId('pwned-results')).toContainText('4.526 lần');
  expect(prefixes.every((p) => /^[0-9A-F]{5}$/.test(p))).toBe(true);
  expect(prefixes).toHaveLength(3); // one request per distinct password

  // Clicking an entry opens it in the vault
  await page.getByRole('button', { name: /Weak/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Weak' })).toBeVisible();
});
