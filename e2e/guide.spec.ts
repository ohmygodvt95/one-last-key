import { type Page, expect, test } from '@playwright/test';
import { MASTER, createVault, resetDb, signIn, tourPopover } from './helpers';

test.beforeEach(() => resetDb());

const path = (page: Page) => new URL(page.url()).pathname;
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Thanh bên' });
const topics = (page: Page) => page.getByRole('navigation', { name: 'Chủ đề' });
const section = (page: Page, name: string) => page.getByRole('heading', { level: 2, name });
const guideSearch = (page: Page) => page.getByRole('searchbox', { name: 'Tìm trong hướng dẫn…' });

/** Unlocks from a deep link; the guide has a search box of its own, so the vault's is named. */
async function unlockHere(page: Page) {
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await page.getByLabel('Master password').fill(MASTER);
  await page.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(page.getByRole('searchbox', { name: 'Tìm theo tên, trang, username…' })).toBeVisible();
}

test('the guide is one click away: sidebar, account menu, shortcuts dialog and Quick Find', async ({ page }) => {
  await signIn(page);
  await createVault(page);

  await sidebar(page).getByRole('button', { name: 'Hướng dẫn sử dụng' }).click();
  await expect(page).toHaveURL(/\/guide$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Hướng dẫn sử dụng' })).toBeVisible();
  await expect(sidebar(page).getByRole('button', { name: 'Hướng dẫn sử dụng' })).toHaveAttribute('aria-current', 'page');
  // Every topic the guide promises is there.
  for (const name of [
    'Bắt đầu: master password và khóa khôi phục',
    'Thêm và sửa mục',
    'Sắp xếp: danh mục, nhãn, yêu thích, trường tùy chỉnh',
    'Tìm kiếm và Tìm nhanh',
    'Phím tắt',
    'Tạo mật khẩu',
    'Kiểm tra mật khẩu và rò rỉ',
    'Mã 2FA và quét mã QR',
    'Lưu trữ, thùng rác và nhân bản',
    'Nhập và xuất dữ liệu',
    'Extension trình duyệt',
    'Khóa kho và mẹo an toàn',
    'Đồng bộ và máy chủ thấy gì',
  ])
    await expect(section(page, name)).toBeAttached();
  await expect(topics(page).getByRole('link')).toHaveCount(13);

  await page.goBack();
  expect(path(page)).toBe('/');
  await page.getByRole('button', { name: /^Tài khoản:/ }).click();
  await page.getByRole('menuitem', { name: 'Hướng dẫn sử dụng' }).click();
  await expect(page).toHaveURL(/\/guide$/);

  // "?" → the guide's shortcut section, which lists exactly what the dialog lists.
  await sidebar(page).getByRole('button', { name: /^Tất cả/ }).click();
  await page.keyboard.press('?');
  const sheet = page.getByRole('dialog', { name: 'Phím tắt' });
  const rows = async (root: ReturnType<Page['locator']>) => (await root.locator('dl > div').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  const inDialog = await rows(sheet);
  expect(inDialog.length).toBeGreaterThan(8);
  await sheet.getByRole('button', { name: 'Hướng dẫn sử dụng' }).click();
  await expect(page).toHaveURL(/\/guide\/shortcuts$/);
  await expect(sheet).toHaveCount(0);
  await expect(section(page, 'Phím tắt')).toBeInViewport();
  expect(await rows(page.getByRole('region', { name: 'Phím tắt' }))).toEqual(inDialog);

  await page.goBack();
  await page.keyboard.press('Control+k');
  await page.getByPlaceholder('Tìm mục hoặc lệnh…').fill('huong dan');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/guide$/);
});

test('sections have their own address: links, Back and Forward, a deep link and a reload land on them', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await sidebar(page).getByRole('button', { name: 'Hướng dẫn sử dụng' }).click();

  await topics(page).getByRole('link', { name: 'Nhập và xuất dữ liệu' }).click();
  await expect(page).toHaveURL(/\/guide\/import-export$/);
  await expect(section(page, 'Nhập và xuất dữ liệu')).toBeInViewport();
  await expect(topics(page).getByRole('link', { name: 'Nhập và xuất dữ liệu' })).toHaveAttribute('aria-current', 'true');
  await topics(page).getByRole('link', { name: 'Kiểm tra mật khẩu và rò rỉ' }).click();
  await expect(page).toHaveURL(/\/guide\/health$/);
  await expect(section(page, 'Kiểm tra mật khẩu và rò rỉ')).toBeInViewport();
  await expect(section(page, 'Nhập và xuất dữ liệu')).not.toBeInViewport();

  await page.goBack();
  await expect(page).toHaveURL(/\/guide\/import-export$/);
  await expect(section(page, 'Nhập và xuất dữ liệu')).toBeInViewport();
  await page.goBack();
  await expect(page).toHaveURL(/\/guide$/);
  await expect(page.getByText('Mọi việc bạn có thể làm với One Last Key')).toBeInViewport();
  await page.goForward();
  await page.goForward();
  await expect(page).toHaveURL(/\/guide\/health$/);
  await expect(section(page, 'Kiểm tra mật khẩu và rò rỉ')).toBeInViewport();

  // A deep link survives the lock screen, and a reload.
  await page.goto('/guide/extension');
  await unlockHere(page);
  expect(path(page)).toBe('/guide/extension');
  await expect(section(page, 'Extension trình duyệt')).toBeInViewport();
  await expect(topics(page).getByRole('link', { name: 'Extension trình duyệt' })).toHaveAttribute('aria-current', 'true');
  await page.reload();
  await unlockHere(page);
  expect(path(page)).toBe('/guide/extension');
  await expect(section(page, 'Extension trình duyệt')).toBeInViewport();
  await expect(tourPopover(page)).toHaveCount(0);

  // An address the guide does not know falls back to its top.
  await page.goto('/guide/no-such-section');
  await unlockHere(page);
  expect(path(page)).toBe('/guide');
});

test('searching the guide filters it, ignoring accents; nothing found offers the way back', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await sidebar(page).getByRole('button', { name: 'Hướng dẫn sử dụng' }).click();

  await guideSearch(page).fill('ro ri');
  await expect(section(page, 'Kiểm tra mật khẩu và rò rỉ')).toBeVisible();
  await expect(section(page, 'Extension trình duyệt')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'mục hướng dẫn khớp' })).toBeVisible();
  await expect(page.locator('main mark').first()).toHaveText(/rò rỉ/i);
  expect(path(page)).toBe('/guide'); // filtering is not navigation

  await guideSearch(page).fill('xyzkhongco');
  await expect(page.getByText('Không có hướng dẫn nào khớp “xyzkhongco”.')).toBeVisible();
  await expect(page.locator('main h2')).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem toàn bộ hướng dẫn' }).click();
  await expect(guideSearch(page)).toHaveValue('');
  await expect(page.locator('main section h2')).toHaveCount(13);

  // Picking a topic while filtering clears the filter and goes there.
  await guideSearch(page).fill('qr');
  await topics(page).getByRole('link', { name: 'Đồng bộ và máy chủ thấy gì' }).click();
  await expect(guideSearch(page)).toHaveValue('');
  await expect(page).toHaveURL(/\/guide\/sync$/);
  await expect(section(page, 'Đồng bộ và máy chủ thấy gì')).toBeInViewport();
});

test('the guide leads straight to features, in English too, and fits a phone', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await sidebar(page).getByRole('button', { name: 'Hướng dẫn sử dụng' }).click();

  await page.getByRole('button', { name: 'Mở Kiểm tra mật khẩu' }).click();
  await expect(page).toHaveURL(/\/health$/);
  await page.goBack();
  await page.getByRole('button', { name: 'Mở Nhập dữ liệu' }).click();
  await expect(page).toHaveURL(/\/settings\/import$/);
  await page.goBack();
  await page.getByRole('button', { name: 'Mở Tạo mật khẩu' }).click();
  await expect(page.getByRole('dialog', { name: 'Tạo mật khẩu' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: 'Cài extension' })).toHaveAttribute('target', '_blank');

  // English through the same switch as the rest of the app.
  await page.getByRole('button', { name: /^Tài khoản:/ }).click();
  await expect(page.getByRole('menuitem', { name: 'English' })).toHaveCount(0); // the languages sit in a submenu
  await page.getByRole('menuitem', { name: /^Ngôn ngữ/ }).click();
  await page.getByRole('menuitem', { name: 'English' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'User guide' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Sync and what the server sees' })).toBeAttached();
  await page.getByRole('button', { name: /^Account:/ }).click();
  await page.getByRole('menuitem', { name: /^Language/ }).click();
  await page.getByRole('menuitem', { name: 'Tiếng Việt' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Hướng dẫn sử dụng' })).toBeVisible();

  // 390 px: a picker replaces the section list, nothing scrolls sideways.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(topics(page)).toBeHidden();
  await page.getByRole('combobox', { name: 'Chủ đề' }).selectOption({ label: 'Khóa kho và mẹo an toàn' });
  await expect(page).toHaveURL(/\/guide\/security$/);
  await expect(section(page, 'Khóa kho và mẹo an toàn')).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.querySelector('main')!.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'Quay lại' }).click(); // the phone's way back to the list
  expect(path(page)).toBe('/');
});
