import { type Page, expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { createVault, listItem, nav, resetDb, signIn, unlock } from './helpers';

test.beforeEach(() => resetDb());

/** Answers breach lookups like the real service; SHA-1("abc123") = 6367C 48DD193D56EA7B0BAAD25B19455E529F5EE. */
async function mockBreaches(page: Page, prefixes: string[]) {
  await page.route('https://api.pwnedpasswords.com/range/*', async (route) => {
    const prefix = route.request().url().split('/').pop()!;
    prefixes.push(prefix);
    const body = prefix === '6367C' ? '48DD193D56EA7B0BAAD25B19455E529F5EE:4526\r\n00000000000000000000000000000000001:0' : '00000000000000000000000000000000001:0';
    await route.fulfill({ status: 200, body, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
}

test('password health finds weak and reused passwords, breach check sends only a hash prefix', async ({ page }) => {
  // The breach check now also runs by itself, so the mock is in place before the first login exists.
  const prefixes: string[] = [];
  await mockBreaches(page, prefixes);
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

  // Without a click: the automatic check found the breached password, and the score counts it.
  await expect(page.getByTestId('pwned-results')).toContainText('Weak');
  await expect(page.getByTestId('pwned-results')).toContainText('4.526 lần');
  await expect(page.getByTestId('breach-status')).toContainText('Kiểm tra lần cuối');
  await expect(page.getByTestId('health-score')).toHaveText('25');
  expect(prefixes.length).toBeGreaterThanOrEqual(3);
  expect(prefixes.every((p) => /^[0-9A-F]{5}$/.test(p))).toBe(true);

  // By hand: every password is checked again, one request per distinct password.
  prefixes.length = 0;
  await page.getByRole('button', { name: 'Kiểm tra rò rỉ' }).click();
  await expect.poll(() => prefixes.length).toBe(3);
  await expect(page.getByRole('button', { name: 'Kiểm tra rò rỉ' })).toBeEnabled();
  await expect(page.getByTestId('pwned-results')).toContainText('4.526 lần');
  expect(prefixes.every((p) => /^[0-9A-F]{5}$/.test(p))).toBe(true);
  expect(prefixes).toHaveLength(3);

  // Clicking an entry opens it in the vault
  await page.getByRole('button', { name: /Weak/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Weak' })).toBeVisible();
});

test('watchtower: warnings on the item itself, one fix per row, ignore and undo, duplicates, 2FA, and the off switch', async ({ page }) => {
  const prefixes: string[] = [];
  await mockBreaches(page, prefixes);
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'Weak', 'https://weak.example', 'b', 'abc123');
  await addLogin(page, 'Kho mã', 'https://github.com/login', 'an', 'Mot-Mat-Khau-Rat-Dai-5512');
  await addLogin(page, 'Cửa hàng', 'https://shop.example', 'an', 'Hai-Mat-Khau-Rat-Dai-7723');
  await addLogin(page, 'Cửa hàng (cũ)', 'https://www.shop.example/login', 'an', 'Hai-Mat-Khau-Rat-Dai-7723');

  // The item says what is wrong with it, breach count included.
  await listItem(page, /^Weak/).click();
  const notices = page.getByTestId('health-notices');
  await expect(notices).toContainText('đã xuất hiện 4.526 lần');
  await expect(notices).toContainText('Mật khẩu này yếu');

  const health = nav(page).getByRole('button', { name: 'Kiểm tra mật khẩu' });
  await health.click();
  await expect(page.getByTestId('health-count-Mục trùng lặp')).toHaveText('1');
  await expect(page.getByText('2 mục giống hệt nhau')).toBeVisible();
  await expect(page.getByTestId('health-count-Có thể bật xác thực hai bước')).toHaveText('1');
  await expect(page.getByTestId('health-count-Mật khẩu dùng lại')).toHaveText('0'); // copies of one account are not "reuse"

  // One fix per row: the 2FA row opens the edit form of that login.
  await page.getByRole('button', { name: 'Thêm khóa 2FA: Kho mã' }).click();
  await expect(page.getByRole('heading', { name: 'Sửa tài khoản' })).toBeVisible();
  await page.getByLabel('Khóa 2FA (TOTP)').fill('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await health.click();
  await expect(page.getByTestId('health-count-Có thể bật xác thực hai bước')).toHaveCount(0);

  // The duplicate row removes the extra copy (and can be undone like any trashing).
  await page.getByRole('button', { name: /^Bỏ bản trùng: Cửa hàng/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã chuyển vào thùng rác' })).toBeVisible();
  await expect(page.getByTestId('health-count-Mục trùng lặp')).toHaveCount(0);

  // Ignore a warning: it leaves the card and the item, is counted, survives a reload, and can be brought back.
  await page.getByTestId('pwned-results').getByRole('button', { name: 'Bỏ qua: Weak' }).click();
  await expect(page.getByTestId('pwned-results')).toHaveCount(0);
  await expect(page.getByText('1 cảnh báo đã bỏ qua')).toBeVisible();
  await page.reload();
  await unlock(page);
  await expect(page.getByText('1 cảnh báo đã bỏ qua')).toBeVisible();
  await expect(page.getByTestId('health-count-Mật khẩu yếu')).toHaveText('1'); // only the breach warning was ignored
  await page.getByRole('button', { name: 'Hiện lại tất cả' }).click();
  await expect(page.getByTestId('pwned-results')).toContainText('Weak');

  // Switched off in Settings: results are forgotten and nothing is asked any more.
  await nav(page).getByRole('button', { name: 'Cài đặt' }).click();
  await page.getByRole('checkbox', { name: 'Tự động kiểm tra rò rỉ' }).click();
  await health.click();
  await expect(page.getByTestId('breach-status')).toContainText('đang tắt');
  await expect(page.getByTestId('pwned-results')).toHaveCount(0);
  prefixes.length = 0;
  await addLogin(page, 'Mới', 'https://moi.example', 'x', 'abc123');
  await page.waitForTimeout(3500); // longer than the automatic check's delay
  expect(prefixes).toEqual([]);
  await listItem(page, /^Weak/).click();
  await expect(page.getByTestId('health-notices')).not.toContainText('đã xuất hiện');
});
