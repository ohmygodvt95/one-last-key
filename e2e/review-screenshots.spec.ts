import type { Page } from '@playwright/test';
import { EXT_ID, addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';
import { SITE_A, createVault, listItem, nav, resetDb, signIn, moveToTrash } from './helpers';

// The end-of-phase review set: main screens in light and dark at 1280px, the key ones at 390px too.
// Visual review only: runs when SHOT_DIR is set.
const SCHEMES = ['light', 'dark'] as const;
const WIDE = { width: 1280, height: 800 };
const NARROW = { width: 390, height: 844 };

const TALL = { width: 1280, height: 1500 };

async function shots(page: Page, dir: string, name: string, opts: { fullPage?: boolean; narrow?: boolean | 'only'; reload?: boolean; tall?: boolean } = {}) {
  const wide = opts.tall ? TALL : WIDE;
  const sizes = opts.narrow === 'only' ? ([['-390', NARROW]] as const) : opts.narrow ? ([['', wide], ['-390', NARROW]] as const) : ([['', wide]] as const);
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [suffix, size] of sizes) {
      await page.setViewportSize(size);
      if (opts.reload) await page.reload();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(350); // let entrance animations finish
      await page.screenshot({ path: `${dir}/${name}${suffix}-${scheme}.png`, fullPage: opts.fullPage });
    }
  }
  await page.setViewportSize(WIDE);
  await page.emulateMedia({ colorScheme: 'light' });
}

async function addNote(page: Page, title: string, body: string) {
  await page.getByRole('button', { name: 'Chọn loại mục' }).click();
  await page.getByRole('menuitem', { name: 'Thêm ghi chú' }).click();
  await page.getByLabel('Tiêu đề').fill(title);
  await page.getByLabel('Nội dung').fill(body);
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

test('review screenshots: web vault', async ({ browser }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  test.setTimeout(300_000);
  resetDb();
  const ctx = await browser.newContext({ viewport: WIDE, baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', locale: 'vi-VN', deviceScaleFactor: 1 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await ctx.newPage();

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Đăng nhập' }).first()).toBeVisible();
  await shots(page, dir!, 'landing', { fullPage: true, narrow: true });

  await page.getByRole('button', { name: 'Đăng nhập' }).first().click();
  await expect(page.locator('#kc-login')).toBeVisible();
  // Keycloak picks its theme when the page loads.
  await shots(page, dir!, 'keycloak-login', { reload: true });

  await signIn(page);
  await createVault(page);
  // First run: an empty vault with three ways to start.
  await shots(page, dir!, 'first-run', { narrow: true });

  // A vault with every kind of item, two categories and a few favourites.
  await page.getByRole('button', { name: 'Quản lý danh mục' }).click();
  for (const name of ['Công việc', 'Tài chính']) {
    await page.getByLabel('Tên danh mục mới').fill(name);
    await page.getByRole('button', { name: 'Thêm', exact: true }).click();
    await expect(page.getByRole('dialog').getByText(name)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Đóng' }).click();
  const logins: [string, string, string, string, string?][] = [
    ['Ngân hàng Vietcombank', 'https://vietcombank.com.vn', 'nguyenvanan', 'Mật-khẩu-Rất-Dài-2026!', 'Tài chính'],
    ['Thư điện tử Gmail', 'https://mail.google.com', 'an.nguyen@gmail.com', 'k7#Vq9!mZ2@pLx4&Rw8t'],
    ['Shopee – mua sắm', 'https://shopee.vn', '0912 345 678', 'Đặt-hàng-mỗi-ngày-88'],
    ['Zalo', 'https://zalo.me', '0912 345 678', 'zalo-pw-123456'],
    ['Điện lực EVN', 'https://cskh.evnhcmc.vn', 'PE0100123456', 'abc123'],
    ['Atlassian Jira', 'https://atlassian.net', 'an.nguyen@congty.vn', 'Shared-Long-Password-7781', 'Công việc'],
    ['Bảo hiểm xã hội VssID', 'https://dichvucong.baohiemxahoi.gov.vn', '7912345678', 'Shared-Long-Password-7781'],
    ['Momo', 'https://momo.vn', '0912 345 678', 'Momo#2026-vi-dien-tu', 'Tài chính'],
    ['GitHub', 'https://github.com', 'an-nguyen', 'Correct-Horse-Battery-Staple-91', 'Công việc'],
  ];
  for (const [name, url, user, pw, category] of logins) {
    await addLogin(page, name, url, user, pw);
    if (category) {
      await page.getByRole('button', { name: 'Sửa' }).click();
      await page.getByRole('combobox', { name: 'Danh mục' }).selectOption({ label: category });
      if (name === 'GitHub') {
        await page.getByLabel('Khóa 2FA (TOTP)').fill('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
        await page.getByLabel('Mật khẩu', { exact: true }).fill('Correct-Horse-Battery-Staple-92');
        await page.getByLabel('Ghi chú').fill('Tài khoản công ty. Mã khôi phục nằm trong ghi chú “Mã khôi phục GitHub”.');
      }
      await page.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(page.getByRole('heading', { name })).toBeVisible();
      await page.getByRole('button', { name: 'Yêu thích' }).last().click();
    }
  }
  await addNote(page, 'Wi-Fi nhà', 'SSID: NhaMinh\nMật khẩu: rat-kho-doan-2026');
  await addNote(page, 'Mã khôi phục GitHub', '1f3a-9c2e\n77b0-4d1a\n0e5f-b6c3');
  await page.getByRole('button', { name: 'Chọn loại mục' }).click();
  await page.getByRole('menuitem', { name: 'Thêm hồ sơ' }).click();
  await page.getByLabel('Tên hồ sơ').fill('Nhà riêng');
  await page.getByLabel('Họ và tên').fill('Nguyễn Văn An');
  await page.getByLabel('Email').fill('an.nguyen@gmail.com');
  await page.getByLabel('Số điện thoại').fill('0912 345 678');
  await page.getByLabel('Địa chỉ', { exact: true }).fill('12 Lê Lợi, phường Bến Nghé');
  await page.getByLabel('Quận/Huyện/Thành phố').fill('Quận 1');
  await page.getByLabel('Tỉnh/Thành phố').fill('TP Hồ Chí Minh');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nhà riêng' })).toBeVisible();
  await shots(page, dir!, 'profile-detail');

  // An item selected: list + detail (the detail alone at 390px).
  await listItem(page, /^GitHub/).click();
  await expect(page.getByTestId('totp-code')).toBeVisible();
  await page.getByRole('button', { name: 'Hiện' }).first().click();
  await page.mouse.move(700, 790);
  await shots(page, dir!, 'vault-item', { narrow: true });
  await page.getByRole('button', { name: 'Chữ lớn' }).click();
  await shots(page, dir!, 'large-type');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Sửa' }).click();
  await expect(page.getByLabel('Tên', { exact: true })).toBeVisible();
  await shots(page, dir!, 'edit-form', { narrow: true });
  await page.getByLabel('Username', { exact: true }).fill('an-nguyen-2');
  await page.getByRole('button', { name: 'Hủy' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await shots(page, dir!, 'unsaved-changes');
  await page.getByRole('button', { name: 'Bỏ thay đổi' }).click();

  await listItem(page, /^Wi-Fi nhà/).click();
  await expect(page.getByTestId('note-body')).toBeVisible();
  await shots(page, dir!, 'note-detail');

  // The list on its own: nothing selected (the list alone at 390px).
  await nav(page).getByRole('button', { name: /Tất cả/ }).click();
  await shots(page, dir!, 'vault', { narrow: true });
  await page.setViewportSize(NARROW);
  await page.getByRole('button', { name: 'Danh mục' }).first().click();
  await expect(nav(page)).toBeVisible();
  await shots(page, dir!, 'sidebar', { narrow: 'only' });
  await page.setViewportSize(NARROW);
  await page.getByRole('button', { name: 'Đóng' }).click();
  await page.setViewportSize(WIDE);

  // Compact density, sorted by most recent.
  await page.getByRole('button', { name: 'Sắp xếp và hiển thị' }).click();
  await shots(page, dir!, 'view-menu');
  await page.getByRole('menuitem', { name: 'Gọn' }).click();
  await listItem(page, /^Momo/).click();
  await shots(page, dir!, 'vault-compact');
  await page.getByRole('button', { name: 'Sắp xếp và hiển thị' }).click();
  await page.getByRole('menuitem', { name: 'Thoải mái' }).click();

  // Search across kinds with the match highlighted (here inside a note and a login's notes).
  await page.getByRole('searchbox').fill('khoi phuc');
  await expect(listItem(page, /^Mã khôi phục GitHub/)).toBeVisible();
  await shots(page, dir!, 'search');
  await page.getByRole('searchbox').fill('không có gì khớp');
  await shots(page, dir!, 'search-empty');
  await page.getByRole('searchbox').fill('');

  // Quick find: recent items and commands, then results with an item's actions.
  await page.keyboard.press('Escape');
  await page.locator('body').press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Tìm nhanh' })).toBeVisible();
  await shots(page, dir!, 'quick-find', { narrow: true });
  await page.getByRole('combobox', { name: 'Tìm nhanh' }).fill('ngan');
  await shots(page, dir!, 'quick-find-results');
  await page.keyboard.press('ArrowRight');
  await shots(page, dir!, 'quick-find-actions');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await page.locator('body').press('?');
  await expect(page.getByRole('dialog', { name: 'Phím tắt' })).toBeVisible();
  await shots(page, dir!, 'shortcuts', { narrow: true });
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /^Tài khoản:/ }).click();
  await expect(page.getByRole('menuitem', { name: 'Khóa' })).toBeVisible();
  await shots(page, dir!, 'account-menu');
  await page.keyboard.press('Escape');

  await nav(page).getByRole('button', { name: /Trang web/ }).click();
  await shots(page, dir!, 'sites');

  await nav(page).getByRole('button', { name: 'Kiểm tra mật khẩu' }).click();
  await expect(page.getByTestId('health-score')).toBeVisible();
  await shots(page, dir!, 'health', { narrow: true });

  await nav(page).getByRole('button', { name: 'Cài đặt' }).click();
  await expect(page.getByRole('heading', { name: 'Cài đặt' })).toBeVisible();
  await shots(page, dir!, 'settings', { narrow: true });
  await page.getByRole('link', { name: 'Tài khoản' }).click();
  await page.getByRole('button', { name: 'Xóa tài khoản', exact: true }).click();
  await shots(page, dir!, 'settings-account', { tall: true });

  // Trash: the item just moved there, with the Undo toast still up.
  await nav(page).getByRole('button', { name: /Tất cả/ }).click();
  await listItem(page, /^Zalo/).click();
  await moveToTrash(page);
  const toast = page.getByRole('status').filter({ hasText: 'Đã chuyển vào thùng rác' });
  await expect(toast).toBeVisible();
  await nav(page).getByRole('button', { name: /Thùng rác/ }).click();
  await listItem(page, /^Zalo/).click();
  await toast.hover(); // a hovered toast waits
  await shots(page, dir!, 'trash-undo', { narrow: true });

  await page.getByRole('button', { name: 'Khóa', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await shots(page, dir!, 'unlock', { narrow: true });
  await page.getByLabel('Master password').fill('sai mật khẩu rồi');
  await page.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(page.getByText('Sai master password.')).toBeVisible();
  await shots(page, dir!, 'unlock-wrong');
  await ctx.close();
});

test('review screenshots: extension popup', async ({ context }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  resetDb();
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Trang thử A', SITE_A, 'alice', 'pw-A');
      await addLogin(web, 'Ngân hàng Vietcombank', 'https://vietcombank.com.vn', 'nguyenvanan', 'pw');
      await addLogin(web, 'Thư điện tử Gmail', 'https://mail.google.com', 'an.nguyen@gmail.com', 'pw');
      await addLogin(web, 'GitHub', 'https://github.com', 'an-nguyen', 'gh');
    },
  });
  await unlockPopup(popup);
  const site = await context.newPage();
  await site.goto(`${SITE_A}/login.html`);
  const p = await openPopup(context);
  await p.setViewportSize({ width: 360, height: 540 });
  for (const scheme of SCHEMES) {
    await p.emulateMedia({ colorScheme: scheme });
    await p.reload();
    await expect(p.getByTestId('popup-item').first()).toBeVisible();
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${dir}/popup-${scheme}.png` });
  }
  // The in-page menu, for the frame chrome.
  await site.bringToFront();
  await site.setViewportSize({ width: 900, height: 600 });
  await site.locator('[data-mp-icon]').first().click();
  await expect(site.frameLocator('iframe[data-mp-menu]').getByText('Trang thử A')).toBeVisible();
  await site.waitForTimeout(300);
  await site.screenshot({ path: `${dir}/inpage-menu-light.png` });
});

// Phase 2: every extension surface, light and dark. Timing-critical states (arming, "saved") are
// triggered once per scheme instead of being re-themed while they last.
test('review screenshots: extension surfaces', async ({ context }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  test.setTimeout(300_000);
  resetDb();
  const POPUP = { width: 360, height: 560 };
  const both = async (page: Page, name: string, settle = 350) => {
    for (const scheme of SCHEMES) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(settle);
      await page.screenshot({ path: `${dir}/${name}-${scheme}.png` });
    }
    await page.emulateMedia({ colorScheme: 'light' });
  };
  const popupPage = async (init?: () => void) => {
    const p = await context.newPage();
    await p.setViewportSize(POPUP);
    if (init) await p.addInitScript(init);
    await p.goto(`chrome-extension://${EXT_ID}/popup.html`);
    return p;
  };
  const menu = (p: Page) => p.frameLocator('iframe[data-mp-menu]');
  const bar = (p: Page) => p.frameLocator('iframe[data-mp-savebar]');

  const first = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Trang thử A', SITE_A, 'alice@example.com', 'pw-A');
      await addLogin(web, 'Trang thử A (quản trị)', SITE_A, 'admin', 'pw-admin');
      await addLogin(web, 'Ngân hàng Vietcombank', 'https://vietcombank.com.vn', 'nguyenvanan', 'Vcb#2026-an');
      await addLogin(web, 'Thư điện tử Gmail', 'https://mail.google.com', 'an.nguyen@gmail.com', 'pw');
      await addLogin(web, 'GitHub', 'https://github.com', 'an-nguyen', 'gh-T0ken!x');
      await addLogin(web, 'Shopee', 'https://shopee.vn', '0912345678', 'pw');
      await addLogin(web, 'Zalo', 'https://zalo.me', '0912345678', 'pw');
    },
  });
  await first.setViewportSize(POPUP);
  await both(first, 'popup-locked');
  await unlockPopup(first);
  await first.close();

  const site = await context.newPage();
  await site.setViewportSize({ width: 900, height: 600 });
  await site.goto(`${SITE_A}/login.html`);
  await expect(site.locator('[data-mp-icon]').first()).toBeVisible();

  // Popup
  let p = await popupPage();
  await expect(p.getByTestId('popup-item').first()).toBeVisible();
  await both(p, 'popup-list');
  await p.getByRole('tab', { name: 'Tất cả' }).click();
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowDown');
  await both(p, 'popup-all');
  await p.getByRole('searchbox').fill('ngan');
  await both(p, 'popup-search');
  await p.getByRole('searchbox').fill('khong co gi');
  await both(p, 'popup-search-empty');
  await p.getByRole('searchbox').fill('github');
  await p.keyboard.press('ArrowRight');
  await expect(p.getByRole('heading', { name: 'GitHub' })).toBeVisible();
  await p.getByRole('button', { name: 'Hiện mật khẩu' }).click();
  await p.mouse.move(180, 500);
  await both(p, 'popup-detail');
  await p.keyboard.press('Escape');
  await p.getByRole('searchbox').fill('quản trị');
  await p.keyboard.press('ArrowRight');
  await expect(p.getByRole('button', { name: 'Điền vào trang' })).toBeVisible();
  await both(p, 'popup-detail-fill');
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await p.getByRole('tab', { name: 'Tạo mật khẩu' }).click();
  await expect(p.getByTestId('generated-password')).toBeVisible();
  await both(p, 'popup-generator', 600);
  await p.getByRole('tab', { name: 'Trang này' }).click();
  await p.getByRole('button', { name: 'Thêm tài khoản' }).click();
  await both(p, 'popup-add');
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: /^Tài khoản:/ }).click();
  await expect(p.getByRole('menuitem', { name: 'Đăng xuất' })).toBeVisible();
  await both(p, 'popup-account-menu');
  await p.keyboard.press('Escape');
  await p.close();

  p = await popupPage(() => {
    const send = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = ((m: { type?: string }) => (m?.type === 'list' ? new Promise(() => {}) : send(m))) as typeof chrome.runtime.sendMessage;
  });
  await expect(p.getByRole('searchbox')).toBeVisible();
  await both(p, 'popup-loading', 200);
  await p.close();
  p = await popupPage(() => {
    const send = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = ((m: { type?: string }) => (m?.type === 'list' ? Promise.resolve({ ok: false, code: 'offline', message: 'offline' }) : send(m))) as typeof chrome.runtime.sendMessage;
  });
  await expect(p.getByRole('alert')).toBeVisible();
  await both(p, 'popup-error');
  await p.close();

  // In-page menu
  await site.bringToFront();
  await site.locator('#user').focus();
  await site.keyboard.press('ArrowDown');
  await expect(menu(site).getByRole('button', { name: /quản trị/ })).toBeEnabled();
  await site.keyboard.press('ArrowDown');
  await both(site, 'inpage-menu');
  await site.keyboard.press('Escape');
  for (const scheme of SCHEMES) {
    await site.emulateMedia({ colorScheme: scheme });
    await site.keyboard.press('ArrowDown');
    await site.locator('iframe[data-mp-menu]').evaluate((el) => ((el as HTMLElement).style.opacity = '0.99'));
    await expect(menu(site).getByText('Đang kích hoạt')).toBeVisible();
    await site.screenshot({ path: `${dir}/inpage-arming-${scheme}.png` });
    await expect(menu(site).getByText('Menu đang bị che')).toBeVisible();
    await site.screenshot({ path: `${dir}/inpage-blocked-${scheme}.png` });
    await site.keyboard.press('Escape');
  }
  await site.emulateMedia({ colorScheme: 'light' });

  await site.goto(`${SITE_A}/low.html`);
  await site.locator('#pass').focus();
  await site.keyboard.press('ArrowDown');
  await expect(menu(site).getByRole('button', { name: /quản trị/ })).toBeEnabled();
  await both(site, 'inpage-flipped');

  await site.goto(`${SITE_A}/signup.html`);
  await site.locator('#np').focus();
  await site.keyboard.press('ArrowDown');
  await expect(menu(site).getByRole('button', { name: 'Tạo mật khẩu mạnh' })).toBeEnabled();
  await both(site, 'inpage-signup');
  await site.keyboard.press('Enter');
  await expect(menu(site).getByTestId('inpage-generated')).toBeVisible();
  await both(site, 'inpage-generated');
  await site.keyboard.press('Escape');

  // Save bar: new login, update, and the confirmation after saving
  const submit = async (user: string, pass: string) => {
    await site.goto(`${SITE_A}/login.html`);
    await site.locator('#user').fill(user);
    await site.locator('#pass').fill(pass);
    await site.locator('#submit').click();
    await expect(bar(site).getByRole('button', { name: /^(Lưu|Cập nhật)$/ })).toBeEnabled();
  };
  await submit('binh.tran@example.com', 'Mua-sam!2026');
  await both(site, 'savebar-save');
  await bar(site).getByLabel('Tên').fill('Trang thử A (Bình)');
  await bar(site).getByRole('button', { name: 'Hiện mật khẩu' }).click();
  await both(site, 'savebar-save-edited');
  await bar(site).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(bar(site).getByText('Đã lưu vào One Last Key')).toBeVisible();
  await site.waitForTimeout(300);
  await site.screenshot({ path: `${dir}/savebar-saved-light.png` });
  await expect(site.locator('iframe[data-mp-savebar]')).toHaveCount(0);
  await submit('alice@example.com', 'pw-A-moi-2026');
  await both(site, 'savebar-update');
  await site.emulateMedia({ colorScheme: 'dark' });
  await bar(site).getByRole('button', { name: 'Cập nhật' }).click();
  await expect(bar(site).getByText('Đã cập nhật mật khẩu')).toBeVisible();
  await site.waitForTimeout(300);
  await site.screenshot({ path: `${dir}/savebar-saved-dark.png` });
  await site.emulateMedia({ colorScheme: 'light' });

  // Locked: popup shown above; here the in-page menu and the save bar
  p = await popupPage();
  await p.getByRole('button', { name: 'Khóa' }).click();
  await expect(p.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await p.close();
  await site.goto(`${SITE_A}/login.html`);
  await site.locator('#user').focus();
  await site.keyboard.press('ArrowDown');
  await expect(menu(site).getByRole('button', { name: 'Mở khóa' })).toBeEnabled();
  await both(site, 'inpage-locked');
  await site.keyboard.press('Escape');
  await site.locator('#user').fill('cuong@example.com');
  await site.locator('#pass').fill('pw-khoa');
  await site.locator('#submit').click();
  await expect(bar(site).getByRole('button', { name: 'Mở khóa' })).toBeEnabled();
  await both(site, 'savebar-locked');

  // Sign-out confirmation, then the signed-out popup
  p = await popupPage();
  await unlockPopup(p);
  await p.getByRole('button', { name: /^Tài khoản:/ }).click();
  await p.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await expect(p.getByRole('alertdialog')).toBeVisible();
  await both(p, 'popup-signout-confirm');
  await p.getByRole('alertdialog').getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(p.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
  await both(p, 'popup-signin');
  await p.close();

  // Callback page: finished (stubbed, so the tab stays) and failed (a stale link)
  const cb = await context.newPage();
  await cb.setViewportSize({ width: 900, height: 600 });
  await cb.addInitScript(() => {
    chrome.runtime.sendMessage = (() => Promise.resolve({ ok: true, data: null })) as typeof chrome.runtime.sendMessage;
    window.close = () => {};
  });
  await cb.goto(`chrome-extension://${EXT_ID}/callback.html?state=x&code=y`);
  await expect(cb.getByRole('heading', { name: 'Đã đăng nhập' })).toBeVisible();
  await both(cb, 'callback-done');
  await cb.close();
  const failed = await context.newPage();
  await failed.setViewportSize({ width: 900, height: 600 });
  await failed.goto(`chrome-extension://${EXT_ID}/callback.html?state=stale&error=access_denied`);
  await expect(failed.getByRole('alert')).toBeVisible();
  await both(failed, 'callback-failed');
});
