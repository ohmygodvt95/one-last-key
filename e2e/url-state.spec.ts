import { expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { MASTER, createVault, listItem, nav, resetDb, signIn, unlock } from './helpers';

test.beforeEach(() => resetDb());

const path = (page: import('@playwright/test').Page) => new URL(page.url()).pathname;

test('the address holds the view, the filter and the open item: Back, Forward and reload keep the place', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'GitHub', 'https://github.com/login', 'octo', 'gh-pass-1');
  await addLogin(page, 'Gmail', 'https://mail.google.com', 'me@gmail.com', 'gm-pass-2');

  await nav(page).getByRole('button', { name: /Tất cả/ }).click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await listItem(page, /GitHub/).click();
  await expect(page).toHaveURL(/\/i\/[0-9a-f-]{36}$/);
  const github = path(page);
  await listItem(page, /Gmail/).click(); // moving between items replaces, it does not stack
  await expect(page.getByRole('heading', { name: 'Gmail' })).toBeVisible();
  const gmail = path(page);
  expect(gmail).not.toBe(github);
  await nav(page).getByRole('button', { name: 'Kiểm tra mật khẩu' }).click();
  await expect(page).toHaveURL(/\/health$/);

  await page.goBack();
  expect(path(page)).toBe(gmail);
  await expect(page.getByRole('heading', { name: 'Gmail' })).toBeVisible();
  await page.goBack();
  expect(path(page)).toBe('/');
  await expect(page.getByText('Chọn một mục để xem chi tiết.')).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Gmail' })).toBeVisible();

  // Reload locks the vault; unlocking returns to the same item.
  await page.reload();
  await unlock(page);
  expect(path(page)).toBe(gmail);
  await expect(page.getByRole('heading', { name: 'Gmail' })).toBeVisible();
  await expect(listItem(page, /Gmail/)).toHaveAttribute('aria-current', 'true');

  // Deep links: a filter, a site (a path with dots), a settings section.
  await page.goto('/favorites');
  await unlock(page);
  await expect(nav(page).getByRole('button', { name: /Yêu thích/ })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Chưa có mục yêu thích.')).toBeVisible();

  await page.goto('/site/github.com');
  await unlock(page);
  await expect(listItem(page, /GitHub/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tất cả' }).getByRole('button')).toHaveCount(1);
  await expect(nav(page).getByRole('button', { name: /Trang web/ })).toHaveAttribute('aria-current', 'page');

  await page.goto('/settings/export');
  await unlock(page);
  await expect(page.getByRole('heading', { name: 'Cài đặt' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Xuất dữ liệu' })).toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('heading', { name: 'Xuất dữ liệu' })).toBeInViewport();
  await page.getByRole('link', { name: 'Bảo mật' }).click();
  await expect(page).toHaveURL(/\/settings\/security$/);

  // A link to something that no longer exists falls back instead of showing a broken page.
  await page.goto('/i/00000000-0000-4000-8000-000000000000');
  await unlock(page);
  await expect(page).toHaveURL(/:\d+\/$/);
  await page.goto('/category/not-a-category');
  await unlock(page);
  await expect(page).toHaveURL(/:\d+\/$/);
  await page.goto('/no/such/page');
  await unlock(page);
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(nav(page).getByRole('button', { name: /Tất cả/ })).toHaveAttribute('aria-current', 'page');
});

test('leaving a form with unsaved changes asks first', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'GitHub', 'https://github.com', 'octo', 'gh-pass-1');
  const item = path(page);

  // Untouched form: leaving is silent.
  await page.getByRole('button', { name: 'Sửa' }).click();
  await nav(page).getByRole('button', { name: /Yêu thích/ }).click();
  await expect(page).toHaveURL(/\/favorites$/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'GitHub' })).toBeVisible();

  // Open the item from the list, so Back has somewhere in the app to go.
  await nav(page).getByRole('button', { name: /Tất cả/ }).click();
  await listItem(page, /GitHub/).click();
  await page.getByRole('button', { name: 'Sửa' }).click();
  await page.getByLabel('Username', { exact: true }).fill('someone-else');
  const ask = page.getByRole('alertdialog', { name: 'Bỏ thay đổi chưa lưu?' });

  // Sidebar: keep editing.
  await nav(page).getByRole('button', { name: /Yêu thích/ }).click();
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Tiếp tục sửa' }).click();
  await expect(page.getByLabel('Username', { exact: true })).toHaveValue('someone-else');
  expect(path(page)).toBe(item);

  // Browser Back: keep editing, and the address is put back.
  await page.goBack();
  await expect(ask).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Username', { exact: true })).toHaveValue('someone-else');
  expect(path(page)).toBe(item);

  // Cancel: discard.
  await page.getByRole('button', { name: 'Hủy' }).click();
  await ask.getByRole('button', { name: 'Bỏ thay đổi' }).click();
  await expect(page.getByRole('heading', { name: 'GitHub' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sao chép username' })).toContainText('octo'); // nothing was saved
});

test('a long screen scrolls in its own pane, never the whole page (one scrollbar)', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  for (const [width, height] of [[1440, 800], [800, 700], [390, 800]] as const) {
    await page.setViewportSize({ width, height });
    for (const view of ['/settings', '/guide', '/health', '/sites', '/authenticator']) {
      await page.goto(view);
      await page.getByLabel('Master password').fill(MASTER);
      await page.getByRole('button', { name: 'Mở khóa' }).click();
      await expect(page.getByRole('main')).toBeVisible();
      const overflow = await page.evaluate(() => document.scrollingElement!.scrollHeight - innerHeight);
      expect(overflow, `${view} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});
