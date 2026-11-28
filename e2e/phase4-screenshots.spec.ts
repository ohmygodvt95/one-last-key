import type { Page } from '@playwright/test';
import { SITE_A, MASTER, createVault, resetDb, signIn, tourPopover } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

// Phase 4 review set: tooltips (web and popup), the user guide, the guided tour; light and dark,
// guide and tour also at 390 px. Visual review only: runs when SHOT_DIR is set. All data is invented.
const WIDE = { width: 1280, height: 800 };
const NARROW = { width: 390, height: 844 };
const STEPS = ['welcome', 'nav', 'add', 'search', 'list', 'health', 'account', 'guide'];

async function both(page: Page, dir: string, name: string) {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${dir}/${name}-${scheme}.png` });
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

const noToasts = (page: Page) => expect(page.locator('div.fixed.bottom-4 [role=status]')).toHaveCount(0, { timeout: 15_000 });

test('phase 4 screenshots: tour, guide and tooltips in the web vault', async ({ browser }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  test.setTimeout(300_000);
  resetDb();
  const ctx = await browser.newContext({ viewport: WIDE, baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', locale: 'vi-VN', deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await signIn(page);

  // The first-run tour over an empty vault: every step.
  await createVault(page, MASTER, { tour: 'keep' });
  for (const [i, id] of STEPS.entries()) {
    await expect(page.locator(`[data-tour-step="${id}"]`)).toBeVisible();
    await both(page, dir!, `web-tour-empty-${i + 1}-${id}`);
    if (i < STEPS.length - 1) await page.getByRole('button', { name: 'Tiếp' }).click();
  }
  await page.getByRole('button', { name: 'Xong' }).click();
  await expect(tourPopover(page)).toHaveCount(0);

  await addLogin(page, 'Hộp thư Sao Mai', 'https://mail.saomai.example', 'an.nguyen', 'Kho-Bau-Rat-Dai-4471');
  await addLogin(page, 'Kho mã', 'https://code.hoasua.example/login', 'an-nguyen', 'Mot-Mat-Khau-Rat-Dai-5512');
  await addLogin(page, 'Ngân hàng Hoa Sữa', 'https://bank.hoasua.example', 'an', 'Hai-Mat-Khau-Rat-Dai-7723');
  await noToasts(page);

  // Tooltips: one with a shortcut, plain ones, one after keyboard focus.
  await page.getByRole('banner').getByRole('button', { name: 'Thêm', exact: true }).hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await both(page, dir!, 'web-tooltip-shortcut-add');
  await page.getByRole('button', { name: 'Sửa', exact: true }).hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await both(page, dir!, 'web-tooltip-shortcut-edit');
  await page.getByRole('button', { name: 'Tùy chọn khác' }).hover(); // against the right edge
  await expect(page.getByRole('tooltip')).toBeVisible();
  await both(page, dir!, 'web-tooltip-edge-right');
  await page.getByRole('button', { name: 'Khóa', exact: true }).hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await both(page, dir!, 'web-tooltip-lock');
  await page.getByRole('button', { name: 'Hiện', exact: true }).hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await both(page, dir!, 'web-tooltip-row-action');
  await page.mouse.move(700, 600);

  // The tour again, now over a vault with items (replayed from the account menu).
  await page.getByRole('navigation', { name: 'Thanh bên' }).getByRole('button', { name: /^Tất cả/ }).click();
  await page.getByRole('button', { name: /^Tài khoản:/ }).click();
  await expect(page.getByRole('menuitem', { name: 'Xem lại vòng giới thiệu' })).toBeVisible();
  await both(page, dir!, 'web-account-menu');
  await page.getByRole('menuitem', { name: 'Xem lại vòng giới thiệu' }).click();
  for (const [i, id] of STEPS.entries()) {
    await expect(page.locator(`[data-tour-step="${id}"]`)).toBeVisible();
    await both(page, dir!, `web-tour-${i + 1}-${id}`);
    if (i < STEPS.length - 1) await page.getByRole('button', { name: 'Tiếp' }).click();
  }
  await page.getByRole('button', { name: 'Xong' }).click();

  // The tour on a phone.
  await page.setViewportSize(NARROW);
  await page.getByRole('button', { name: 'Thêm thao tác' }).hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await both(page, dir!, 'web-tooltip-edge-390');
  await page.getByRole('button', { name: 'Thêm thao tác' }).click();
  await page.getByRole('menuitem', { name: 'Xem lại vòng giới thiệu' }).click();
  for (const [i, id] of STEPS.entries()) {
    await expect(page.locator(`[data-tour-step="${id}"]`)).toBeVisible();
    await both(page, dir!, `web-tour-390-${i + 1}-${id}`);
    if (i < STEPS.length - 1) await page.getByRole('button', { name: 'Tiếp' }).click();
  }
  await page.getByRole('button', { name: 'Xong' }).click();

  // The guide: top, a middle section, search with and without results; wide and narrow.
  for (const [suffix, size] of [['', WIDE], ['-390', NARROW]] as const) {
    await page.setViewportSize(size);
    await page.goto('/guide');
    await page.getByLabel('Master password').fill(MASTER);
    await page.getByRole('button', { name: 'Mở khóa' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Hướng dẫn sử dụng' })).toBeVisible();
    await both(page, dir!, `web-guide-top${suffix}`);
    if (suffix) await page.getByRole('combobox', { name: 'Chủ đề' }).selectOption({ label: 'Kiểm tra mật khẩu và rò rỉ' });
    else await page.getByRole('navigation', { name: 'Chủ đề' }).getByRole('link', { name: 'Kiểm tra mật khẩu và rò rỉ' }).click();
    await page.waitForTimeout(900);
    await both(page, dir!, `web-guide-health${suffix}`);
    if (suffix) await page.getByRole('combobox', { name: 'Chủ đề' }).selectOption({ label: 'Phím tắt' });
    else await page.getByRole('navigation', { name: 'Chủ đề' }).getByRole('link', { name: 'Phím tắt' }).click();
    await page.waitForTimeout(900);
    await both(page, dir!, `web-guide-shortcuts${suffix}`);
    if (suffix) await page.getByRole('combobox', { name: 'Chủ đề' }).selectOption({ label: 'Extension trình duyệt' });
    else await page.getByRole('navigation', { name: 'Chủ đề' }).getByRole('link', { name: 'Extension trình duyệt' }).click();
    await page.waitForTimeout(900);
    await both(page, dir!, `web-guide-extension${suffix}`);
    await page.getByRole('searchbox', { name: 'Tìm trong hướng dẫn…' }).fill('ma qr');
    await expect(page.locator('main mark').first()).toBeVisible();
    await both(page, dir!, `web-guide-search${suffix}`);
    await page.getByRole('searchbox', { name: 'Tìm trong hướng dẫn…' }).fill('xyzkhongco');
    await expect(page.getByRole('button', { name: 'Xem toàn bộ hướng dẫn' })).toBeVisible();
    await both(page, dir!, `web-guide-search-none${suffix}`);
  }

  // The whole guide in one picture, to read it through.
  await page.setViewportSize(WIDE);
  await page.getByRole('button', { name: 'Xem toàn bộ hướng dẫn' }).click();
  const height = await page.evaluate(() => document.querySelector('main')!.scrollHeight + 80);
  await page.setViewportSize({ width: 1280, height: Math.min(height, 12000) });
  await page.evaluate(() => document.querySelector('main')!.scrollTo(0, 0));
  await both(page, dir!, 'web-guide-full');
  await page.setViewportSize(WIDE);

  // The shortcuts dialog with its way on to the guide.
  await page.goto('/');
  await page.getByLabel('Master password').fill(MASTER);
  await page.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Phím tắt' })).toBeVisible();
  await both(page, dir!, 'web-shortcuts-dialog');
  await ctx.close();
});

test('phase 4 screenshots: tooltips in the extension popup', async ({ context }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  resetDb();
  const first = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Hộp thư Sao Mai', `${SITE_A}/login.html`, 'an.nguyen', 'Kho-Bau-Rat-Dai-4471');
      await addLogin(web, 'Kho mã', 'https://code.hoasua.example/login', 'an-nguyen', 'Mot-Mat-Khau-Rat-Dai-5512');
    },
  });
  await unlockPopup(first);
  await first.close();
  const p = await openPopup(context);
  await p.setViewportSize({ width: 360, height: 560 });
  await p.reload();
  await p.getByRole('tab', { name: 'Tất cả' }).click();
  await expect(p.getByTestId('popup-item')).toHaveCount(2);

  await p.getByRole('button', { name: 'Khóa', exact: true }).hover();
  await expect(p.getByRole('tooltip')).toBeVisible();
  await both(p, dir!, 'ext-tooltip-header-edge');
  await p.getByRole('tab', { name: 'Tạo mật khẩu' }).hover();
  await expect(p.getByRole('tooltip')).toBeVisible();
  await both(p, dir!, 'ext-tooltip-tab');
  await p.getByTestId('popup-item').first().hover();
  await p.getByTestId('popup-item').first().locator('button[aria-label]').last().hover();
  await expect(p.getByRole('tooltip')).toBeVisible();
  await both(p, dir!, 'ext-tooltip-row-edge');
  await p.getByRole('tab', { name: 'Tạo mật khẩu' }).click();
  await p.getByRole('button', { name: 'Lưu thành tài khoản mới' }).hover();
  await expect(p.getByRole('tooltip')).toBeVisible();
  await both(p, dir!, 'ext-tooltip-generator-edge');
  await p.getByRole('button', { name: 'Ký tự đặc biệt' }).hover();
  await expect(p.getByRole('tooltip')).toBeVisible();
  await both(p, dir!, 'ext-tooltip-generator-chip');
});
