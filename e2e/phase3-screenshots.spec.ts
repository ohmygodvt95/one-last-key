import { join } from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { createVault, listItem, nav, resetDb, signIn } from './helpers';

// Phase 3 review set (web): every new surface in light and dark. Visual review only: runs when SHOT_DIR is set.
// All data is invented.
const WIDE = { width: 1280, height: 800 };
const NARROW = { width: 390, height: 844 };
const fixture = (name: string) => join(import.meta.dirname, 'fixtures', name);

async function shots(page: Page, dir: string, name: string, opts: { fullPage?: boolean; narrow?: boolean; keepToasts?: boolean } = {}) {
  // Toasts from the steps before would sit on top of what the picture is about.
  if (!opts.keepToasts) await expect(page.locator('div.fixed.bottom-4 [role=status]')).toHaveCount(0, { timeout: 15_000 });
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [suffix, size] of opts.narrow ? ([['', WIDE], ['-390', NARROW]] as const) : ([['', WIDE]] as const)) {
      await page.setViewportSize(size);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(350);
      await page.screenshot({ path: `${dir}/web-${name}${suffix}-${scheme}.png`, fullPage: opts.fullPage });
    }
  }
  await page.setViewportSize(WIDE);
  await page.emulateMedia({ colorScheme: 'light' });
}

test('phase 3 screenshots: web vault', async ({ browser }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  test.setTimeout(300_000);
  resetDb();
  const ctx = await browser.newContext({ viewport: WIDE, baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', locale: 'vi-VN', deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  // SHA-1("abc123") = 6367C 48DD193D56EA7B0BAAD25B19455E529F5EE
  await page.route('https://api.pwnedpasswords.com/range/*', (route) =>
    route.fulfill({ status: 200, body: route.request().url().endsWith('/6367C') ? '48DD193D56EA7B0BAAD25B19455E529F5EE:4526' : '00000000000000000000000000000000001:0', headers: { 'Access-Control-Allow-Origin': '*' } }),
  );
  await signIn(page);
  await createVault(page);

  // Import preview (Bitwarden JSON), then the imported vault.
  await nav(page).getByRole('button', { name: 'Cài đặt' }).click();
  await page.locator('#import-file').setInputFiles(fixture('bitwarden.json'));
  await expect(page.getByTestId('import-preview')).toBeVisible();
  await page.getByTestId('import-preview').scrollIntoViewIfNeeded();
  await shots(page, dir!, 'import-preview');
  await page.getByRole('button', { name: 'Nhập', exact: true }).click();
  await expect(page.getByTestId('import-result')).toBeVisible();

  await nav(page).getByRole('button', { name: /^Tất cả/ }).click();
  await addLogin(page, 'Hộp thư cũ', 'http://mail.saomai.example', 'an@saomai.example', 'abc123');
  await addLogin(page, 'Kho mã', 'https://github.com/login', 'an-nguyen', 'Mot-Mat-Khau-Rat-Dai-5512');
  await addLogin(page, 'Cửa hàng Hoa Sữa', 'https://shop.hoasua.example', 'an', 'Hai-Mat-Khau-Rat-Dai-7723');
  await addLogin(page, 'Cửa hàng Hoa Sữa (cũ)', 'https://www.shop.hoasua.example/login', 'an', 'Hai-Mat-Khau-Rat-Dai-7723');

  // Edit form: tags with suggestions, custom fields, the QR button.
  await listItem(page, /Ngân hàng Sao Mai/).click();
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await page.getByLabel('Nhãn', { exact: true }).fill('Tài chính,');
  await page.getByLabel('Nhãn', { exact: true }).fill('Gia đình,');
  await page.getByRole('button', { name: 'Thêm trường' }).click();
  await page.getByLabel('Nhãn trường 4').fill('Trang hỗ trợ');
  await page.getByLabel('Kiểu 4').selectOption('url');
  await page.getByLabel('Giá trị 4').fill('https://help.saomai.example');
  await page.getByLabel('Khóa 2FA (TOTP)').scrollIntoViewIfNeeded();
  await shots(page, dir!, 'form-login-top');
  await page.getByLabel('Giá trị 4').scrollIntoViewIfNeeded();
  await shots(page, dir!, 'form-tags-fields', { narrow: true });
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ngân hàng Sao Mai' })).toBeVisible();

  // Tag a second item so the sidebar shows counts.
  await listItem(page, /Wifi văn phòng/).click();
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await page.getByLabel('Nhãn', { exact: true }).fill('Công việc,');
  await shots(page, dir!, 'form-tag-suggestions');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Wifi văn phòng' })).toBeVisible();

  // Login detail: custom fields, tags, sidebar with Nhãn / Lưu trữ.
  await listItem(page, /Ngân hàng Sao Mai/).click();
  await expect(page.getByText('KH-7781')).toBeVisible();
  await shots(page, dir!, 'detail-fields-tags', { narrow: true });
  await page.getByText('Trang hỗ trợ').scrollIntoViewIfNeeded();
  await shots(page, dir!, 'detail-fields-tags-bottom');

  // The "more" menu.
  await page.getByRole('button', { name: 'Tùy chọn khác' }).click();
  await expect(page.getByRole('menuitem', { name: 'Nhân bản' })).toBeVisible();
  await shots(page, dir!, 'item-menu');
  await page.keyboard.press('Escape');

  // Card: detail and form.
  await listItem(page, /Thẻ Visa Sao Mai/).click();
  await expect(page.getByTestId('card-number')).toBeVisible();
  await shots(page, dir!, 'card-detail', { narrow: true });
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await shots(page, dir!, 'card-form');
  await page.getByRole('button', { name: 'Hủy' }).click();
  await nav(page).getByRole('button', { name: /^Thẻ thanh toán/ }).click();
  await shots(page, dir!, 'cards-list');

  // A tag filter.
  await nav(page).getByRole('button', { name: /^Tài chính/ }).last().click(); // the category of the same name comes first
  await expect(page).toHaveURL(/\/tag\//);
  await shots(page, dir!, 'tag-filter');

  // Health warnings on the item itself.
  await nav(page).getByRole('button', { name: /^Tất cả/ }).click();
  await listItem(page, /Hộp thư cũ/).click();
  await expect(page.getByTestId('health-notices')).toContainText('4.526');
  await shots(page, dir!, 'item-warnings', { narrow: true });

  // Archive: toast with Undo, then the archive list and the archived item's notice.
  await listItem(page, /^Kho mã/).click();
  await page.getByRole('button', { name: 'Tùy chọn khác' }).click();
  await page.getByRole('menuitem', { name: 'Lưu trữ', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu trữ' })).toBeVisible();
  await shots(page, dir!, 'archive-toast', { keepToasts: true });
  await nav(page).getByRole('button', { name: /^Lưu trữ/ }).click();
  await listItem(page, /Diễn đàn/).click();
  await expect(page.getByText(/đang được lưu trữ/)).toBeVisible();
  await shots(page, dir!, 'archive', { narrow: true });
  await listItem(page, /^Kho mã/).click();
  await page.getByRole('button', { name: 'Tùy chọn khác' }).click();
  await page.getByRole('menuitem', { name: 'Bỏ lưu trữ' }).click();

  // Watchtower.
  await nav(page).getByRole('button', { name: 'Kiểm tra mật khẩu' }).click();
  await expect(page.getByTestId('pwned-results')).toContainText('Hộp thư cũ');
  await page.getByTestId('pwned-results').getByRole('button', { name: /^Bỏ qua: Hộp thư cũ/ }).hover();
  await shots(page, dir!, 'health', { narrow: true });
  await page.getByTestId('health-count-Có thể bật xác thực hai bước').scrollIntoViewIfNeeded();
  await shots(page, dir!, 'health-groups', { narrow: true });
  await page.getByRole('button', { name: /^Bỏ qua: Kho mã/ }).click();
  await expect(page.getByText('1 cảnh báo đã bỏ qua')).toBeVisible();
  await page.getByText('1 cảnh báo đã bỏ qua').scrollIntoViewIfNeeded();
  await shots(page, dir!, 'health-ignored');

  // Settings → Security: the automatic breach check switch.
  await nav(page).getByRole('button', { name: 'Cài đặt' }).click();
  await expect(page.getByRole('checkbox', { name: 'Tự động kiểm tra rò rỉ' })).toBeVisible();
  await shots(page, dir!, 'settings-security', { narrow: true });

  // QR: the result message after scanning a picture.
  await nav(page).getByRole('button', { name: /^Tất cả/ }).click();
  await listItem(page, /^Cửa hàng Hoa Sữa(?! \()/).first().click();
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await page.getByTestId('totp-qr-file').setInputFiles(fixture('totp-qr.png'));
  await expect(page.getByText('Đã đọc mã QR và điền khóa 2FA.')).toBeVisible();
  await page.getByLabel('Khóa 2FA (TOTP)').scrollIntoViewIfNeeded();
  await shots(page, dir!, 'qr-scanned', { narrow: true });
  await page.getByTestId('totp-qr-file').setInputFiles(fixture('url-qr.png'));
  await expect(page.getByText(/không phải mã thiết lập/)).toBeVisible();
  await shots(page, dir!, 'qr-error');
  await ctx.close();
});
