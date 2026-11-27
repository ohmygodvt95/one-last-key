import { expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { createVault, listItem, nav, resetDb, signIn, unlock } from './helpers';

test.beforeEach(() => resetDb());

const search = (page: import('@playwright/test').Page) => page.getByRole('searchbox');
const menu = async (page: import('@playwright/test').Page, item: string) => {
  await page.getByRole('button', { name: 'Tùy chọn khác' }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
};

test('tags and custom fields: add with suggestions, filter in the sidebar, find by search, survive a reload', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await signIn(page);
  await createVault(page);

  // First login: two tags, three custom fields of each type.
  await page.getByRole('banner').getByRole('button', { name: 'Thêm' }).click();
  await page.getByLabel('Tên', { exact: true }).fill('Ngân hàng Sao Mai');
  await page.getByLabel('Username', { exact: true }).fill('an.nguyen');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Kho-Bau-Rat-Dai-4471');
  await page.getByLabel('Nhãn', { exact: true }).fill('Tài chính');
  await page.getByLabel('Nhãn', { exact: true }).press('Enter');
  await page.getByLabel('Nhãn', { exact: true }).fill('Gia đình,');
  await expect(page.getByTestId('tag-chip')).toHaveText(['Tài chính', 'Gia đình']);
  await page.getByRole('button', { name: 'Thêm trường' }).click();
  await page.getByLabel('Nhãn trường 1').fill('Mã khách hàng');
  await page.getByLabel('Giá trị 1').fill('KH-7781');
  await page.getByRole('button', { name: 'Thêm trường' }).click();
  await page.getByLabel('Nhãn trường 2').fill('PIN');
  await page.getByLabel('Kiểu 2').selectOption('hidden');
  await page.getByLabel('Giá trị 2').fill('904512');
  await page.getByRole('button', { name: 'Thêm trường' }).click();
  await page.getByLabel('Nhãn trường 3').fill('Trang hỗ trợ');
  await page.getByLabel('Kiểu 3').selectOption('url');
  await page.getByLabel('Giá trị 3').fill('https://help.saomai.example');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ngân hàng Sao Mai' })).toBeVisible();

  // The detail pane shows them; the hidden one is masked until revealed and copies as a secret.
  await expect(page.getByText('KH-7781')).toBeVisible();
  await expect(page.getByTestId('custom-hidden')).toHaveText('••••••••');
  await expect(page.getByRole('link', { name: 'Mở liên kết' })).toHaveAttribute('href', 'https://help.saomai.example');
  await page.getByRole('button', { name: 'Sao chép: PIN' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('904512');

  // Second item (a note) reuses a tag from the suggestions.
  await page.getByRole('button', { name: 'Chọn loại mục' }).click();
  await page.getByRole('menuitem', { name: 'Thêm ghi chú' }).click();
  await page.getByLabel('Tiêu đề').fill('Két sắt');
  await page.getByLabel('Nội dung').fill('Mã két: hỏi bố');
  await page.getByRole('group', { name: 'Nhãn đã dùng' }).getByRole('button', { name: 'Gia đình' }).click();
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Két sắt' })).toBeVisible();

  // Sidebar: one row per tag with its count; the filter lists every kind carrying it and lives in the URL.
  await nav(page).getByRole('button', { name: /^Gia đình/ }).click();
  await expect(page).toHaveURL(/\/tag\/Gia%20%C4%91%C3%ACnh$/);
  await expect(listItem(page, /Ngân hàng Sao Mai/)).toBeVisible();
  await expect(listItem(page, /Két sắt/)).toBeVisible();
  await nav(page).getByRole('button', { name: /^Tài chính/ }).click();
  await expect(listItem(page, /Ngân hàng Sao Mai/)).toBeVisible();
  await expect(listItem(page, /Két sắt/)).toHaveCount(0);

  // A tag chip on the item opens the same filter.
  await listItem(page, /Ngân hàng Sao Mai/).click();
  await page.getByRole('group', { name: 'Nhãn', exact: true }).getByRole('button', { name: 'Gia đình' }).click();
  await expect(page).toHaveURL(/\/tag\/Gia/);

  // Search: by tag, by field value, by a hidden field's label, never by its value.
  await nav(page).getByRole('button', { name: /^Tất cả/ }).click();
  await search(page).fill('kh-7781');
  await expect(listItem(page, /Ngân hàng Sao Mai/)).toBeVisible();
  await expect(listItem(page, /Két sắt/)).toHaveCount(0);
  await search(page).fill('904512');
  await expect(page.getByText('Không tìm thấy mục nào.')).toBeVisible();
  await search(page).fill('tai chinh');
  await expect(listItem(page, /Ngân hàng Sao Mai/)).toBeVisible();
  await search(page).fill('');

  // Everything is in the encrypted item: it is still there after a reload and unlock.
  await page.reload();
  await unlock(page);
  await nav(page).getByRole('button', { name: /^Tài chính/ }).click();
  await listItem(page, /Ngân hàng Sao Mai/).click();
  await expect(page.getByText('KH-7781')).toBeVisible();

  // Removing the last use of a tag removes its row.
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await page.getByRole('button', { name: 'Bỏ nhãn Tài chính' }).click();
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(nav(page).getByRole('button', { name: /^Tài chính/ })).toHaveCount(0);
});

test('payment card: add, masked number and CVV, own filter, copy clears like a password', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await signIn(page);
  await createVault(page);

  await page.getByRole('button', { name: 'Chọn loại mục' }).click();
  await page.getByRole('menuitem', { name: 'Thêm thẻ thanh toán' }).click();
  await page.getByLabel('Tên', { exact: true }).fill('Thẻ Visa Sao Mai');
  await page.getByLabel('Chủ thẻ').fill('NGUYEN VAN AN');
  await page.getByLabel('Số thẻ').fill('4111 1111 1111 1111');
  await page.getByLabel('Tháng hết hạn').selectOption('03');
  await page.getByLabel('Năm hết hạn').fill('2031');
  await page.getByLabel('Mã bảo mật (CVV)').fill('737');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Thẻ Visa Sao Mai' })).toBeVisible();

  await expect(page.getByTestId('card-number')).toHaveText('•••• •••• •••• 1111');
  await expect(page.getByTestId('card-cvv')).toHaveText('•••');
  await expect(page.getByText('03/2031')).toBeVisible();
  await page.getByRole('button', { name: 'Sao chép số thẻ' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('4111111111111111');
  await expect(page.getByRole('status').filter({ hasText: 'tự xóa sau 30 giây' })).toBeVisible();

  // Listed under All with brand and last four digits, and alone under "Thẻ thanh toán".
  await expect(listItem(page, /Thẻ Visa Sao Mai.*Visa •••• 1111/)).toBeVisible();
  await addLogin(page, 'Forum', 'https://forum.example', 'an', 'Mot-Mat-Khau-Dai-11');
  await nav(page).getByRole('button', { name: /^Thẻ thanh toán/ }).click();
  await expect(page).toHaveURL(/\/cards$/);
  await expect(listItem(page, /Thẻ Visa Sao Mai/)).toBeVisible();
  await expect(listItem(page, /Forum/)).toHaveCount(0);

  // The number is never searchable.
  await search(page).fill('4111');
  await expect(page.getByText('Không tìm thấy mục nào.')).toBeVisible();
});

test('archive hides an item from lists and search until it is unarchived; duplicate makes an independent copy', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'Diễn đàn cũ', 'https://forum.example', 'an', 'Mot-Mat-Khau-Dai-11');
  await addLogin(page, 'Hộp thư', 'https://mail.example', 'an@mail.example', 'Hai-Mat-Khau-Dai-22');

  // Archive from the item's menu.
  await listItem(page, /Diễn đàn cũ/).click();
  await menu(page, 'Lưu trữ');
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu trữ' })).toBeVisible();
  await expect(listItem(page, /Diễn đàn cũ/)).toHaveCount(0);
  await search(page).fill('dien dan');
  await expect(page.getByText('Không tìm thấy mục nào.')).toBeVisible();
  await search(page).fill('');

  // Undo brings it straight back.
  await page.getByRole('status').getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(listItem(page, /Diễn đàn cũ/)).toBeVisible();

  // Archive again; it lives under "Lưu trữ" and says so.
  await listItem(page, /Diễn đàn cũ/).click();
  await menu(page, 'Lưu trữ');
  await nav(page).getByRole('button', { name: /^Lưu trữ/ }).click();
  await expect(page).toHaveURL(/\/archive$/);
  await listItem(page, /Diễn đàn cũ/).click();
  await expect(page.getByText(/đang được lưu trữ/)).toBeVisible();

  // Still archived after reload; unarchive returns it to All.
  await page.reload();
  await unlock(page);
  await expect(listItem(page, /Diễn đàn cũ/)).toBeVisible();
  await menu(page, 'Bỏ lưu trữ');
  await nav(page).getByRole('button', { name: /^Tất cả/ }).click();
  await expect(listItem(page, /Diễn đàn cũ/)).toBeVisible();

  // Duplicate: a new item named "(bản sao)" opens; editing it leaves the original alone.
  await listItem(page, /Hộp thư/).click();
  await menu(page, 'Nhân bản');
  await expect(page.getByRole('heading', { name: 'Hộp thư (bản sao)' })).toBeVisible();
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await page.getByLabel('Username', { exact: true }).fill('ban-sao@mail.example');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await listItem(page, /^Hộp thư(?! \(bản sao\))/).first().click();
  await expect(page.getByRole('heading', { name: 'Hộp thư', exact: true })).toBeVisible();
  await expect(page.getByText('an@mail.example', { exact: true }).first()).toBeVisible();
});
