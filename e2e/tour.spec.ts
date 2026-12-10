import { type Page, expect, test } from '@playwright/test';
import { addLogin } from './extension';
import { MASTER, createVault, resetDb, signIn, skipTour, tourPopover, unlock } from './helpers';

// The guided tour as a new person meets it. Everywhere else the helpers skip it (helpers.ts: skipTour).
test.beforeEach(() => resetDb());

const STEPS = ['welcome', 'nav', 'add', 'search', 'list', 'health', 'authenticator', 'account', 'guide'];
const spotlight = (page: Page) => page.locator('[data-tour-spotlight]');
const step = (page: Page, id: string) => page.locator(`[data-tour-step="${id}"]`);
const settingsSaved = (page: Page) => page.waitForResponse((r) => r.request().method() === 'PUT' && /\/items\//.test(r.url()) && r.ok());

/** The tour stays away: long enough for its start delay to have passed several times over. */
async function expectNoTour(page: Page) {
  await page.waitForTimeout(1500);
  await expect(tourPopover(page)).toHaveCount(0);
}

/** The popover is wholly on screen, and so is whatever it points at; they do not cover each other unless the target fills the screen. */
async function expectWellPlaced(page: Page) {
  const view = page.viewportSize()!;
  await expect(async () => {
    const pop = (await tourPopover(page).boundingBox())!;
    expect(pop.x).toBeGreaterThanOrEqual(0);
    expect(pop.y).toBeGreaterThanOrEqual(0);
    expect(pop.x + pop.width).toBeLessThanOrEqual(view.width);
    expect(pop.y + pop.height).toBeLessThanOrEqual(view.height);
    if ((await spotlight(page).count()) === 0) return;
    const lit = (await spotlight(page).boundingBox())!;
    expect(lit.width).toBeGreaterThan(8);
    expect(lit.height).toBeGreaterThan(8);
    expect(lit.x).toBeGreaterThanOrEqual(0);
    expect(lit.y).toBeGreaterThanOrEqual(0);
    expect(lit.x + lit.width).toBeLessThanOrEqual(view.width);
    expect(lit.y + lit.height).toBeLessThanOrEqual(view.height);
    if ((await tourPopover(page).getAttribute('data-side')) === 'over') return;
    const apart = pop.x >= lit.x + lit.width || pop.x + pop.width <= lit.x || pop.y >= lit.y + lit.height || pop.y + pop.height <= lit.y;
    expect(apart).toBe(true);
  }).toPass({ timeout: 5000 });
}

test('a new account gets the tour after the recovery key: next, back, keys, skip; skipping is remembered', async ({ page }) => {
  await signIn(page);
  // Never on the security-critical first-run screens.
  await expect(page.getByRole('heading', { name: 'Tạo master password' })).toBeVisible();
  await page.getByLabel('Master password', { exact: true }).fill(MASTER);
  await page.getByLabel('Nhập lại master password').fill(MASTER);
  await page.getByRole('button', { name: 'Tạo kho' }).click();
  await expect(page.getByTestId('recovery-key')).toBeVisible();
  await expectNoTour(page);
  await page.getByLabel('Tôi đã cất khóa khôi phục ở nơi an toàn').click();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();

  // It starts by itself, as a dialog that takes the keyboard.
  const tour = page.getByRole('dialog', { name: 'Chào mừng bạn đến One Last Key' });
  await expect(tour).toBeVisible();
  await expect(tour).toContainText('1/9');
  await expect(tour.getByText('Bước 1 trên 9')).toBeAttached(); // for screen readers
  await expect(tour.getByRole('button', { name: 'Tiếp' })).toBeFocused();
  await expect(tour.getByRole('button', { name: 'Quay lại' })).toHaveCount(0);
  await expect(spotlight(page)).toHaveCount(0); // the welcome points at nothing

  // The vault's own shortcuts are suspended while it is open.
  await page.keyboard.press('n');
  await page.keyboard.press('?');
  await expect(page.getByRole('heading', { name: 'Thêm tài khoản' })).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Phím tắt' })).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe('/');

  // Next: the sidebar is lit up.
  await tour.getByRole('button', { name: 'Tiếp' }).click();
  await expect(step(page, 'nav')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Thanh bên' })).toContainText('2/9');
  await expect(spotlight(page)).toBeVisible();
  await expect(async () => {
    const lit = (await spotlight(page).boundingBox())!;
    const target = (await page.locator('[data-tour="nav"]').boundingBox())!;
    expect(Math.abs(lit.x + lit.width / 2 - (target.x + target.width / 2))).toBeLessThan(8);
    expect(Math.abs(lit.height - target.height)).toBeLessThan(16);
  }).toPass({ timeout: 5000 });
  await expectWellPlaced(page);

  // Back, then on with the keyboard: → and Enter (focus is on Next).
  await page.getByRole('button', { name: 'Quay lại' }).click();
  await expect(step(page, 'welcome')).toBeVisible();
  await page.keyboard.press('ArrowLeft'); // already the first step
  await expect(step(page, 'welcome')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(step(page, 'add')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Thêm mục' })).toContainText('3/9');
  await page.keyboard.press('Enter');
  await expect(step(page, 'search')).toBeVisible();
  await expect(step(page, 'search').locator('kbd')).toHaveText(['Ctrl', 'K']); // from the shortcut table
  await page.keyboard.press('ArrowLeft');
  await expect(step(page, 'add')).toBeVisible();

  // Skip ends it and is saved in the vault.
  await skipTour(page);
  await expect(spotlight(page)).toHaveCount(0);
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.keyboard.press('n'); // shortcuts are back
  await expect(page.getByRole('heading', { name: 'Thêm tài khoản' })).toBeVisible();

  // Not again after a reload…
  await page.reload();
  await unlock(page);
  await expectNoTour(page);
});

test('every step points at something on screen; Done is remembered on a second sign-in', async ({ page, browser }) => {
  await signIn(page);
  await createVault(page, MASTER, { tour: 'keep' });
  for (const [i, id] of STEPS.entries()) {
    await expect(step(page, id)).toBeVisible();
    await expect(tourPopover(page)).toContainText(`${i + 1}/${STEPS.length}`);
    if (id !== 'welcome') await expect(spotlight(page)).toBeVisible();
    await expectWellPlaced(page);
    if (i < STEPS.length - 1) await page.getByRole('button', { name: 'Tiếp' }).click();
  }
  // The last step: Done, and nothing left to skip.
  const last = page.getByRole('dialog', { name: 'Hướng dẫn sử dụng' });
  await expect(last.getByRole('button', { name: 'Bỏ qua' })).toHaveCount(0);
  const saved = settingsSaved(page);
  await last.getByRole('button', { name: 'Xong' }).click();
  await saved;
  await expect(tourPopover(page)).toHaveCount(0);

  // Another browser, same account: "seen" came along with the vault.
  const other = await browser.newContext({ baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173' });
  const page2 = await other.newPage();
  await signIn(page2);
  await unlock(page2);
  await expectNoTour(page2);
  await other.close();
});

test('the tour never covers the lock screen, adapts to a screen without the list, and Esc counts as seen', async ({ page }) => {
  await signIn(page);
  await createVault(page, MASTER, { tour: 'keep' });
  await expect(step(page, 'welcome')).toBeVisible();

  // Neither skipped nor finished: a reload locks the vault and the tour is gone with it.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await expectNoTour(page);

  // It has not been seen, so the next unlock offers it again. On a deep link to Settings there is
  // no list: that step is left out and the place is kept.
  await page.goto('/settings/security');
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await page.getByLabel('Master password').fill(MASTER);
  await page.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(step(page, 'welcome')).toBeVisible();
  await expect(tourPopover(page)).toContainText('1/8');
  for (const id of ['nav', 'add', 'search', 'health']) {
    await page.keyboard.press('ArrowRight');
    await expect(step(page, id)).toBeVisible();
    await expectWellPlaced(page);
  }
  expect(new URL(page.url()).pathname).toBe('/settings/security');
  const saved = settingsSaved(page);
  await page.keyboard.press('Escape');
  await saved;
  await expect(tourPopover(page)).toHaveCount(0);

  await page.reload();
  await unlock(page);
  await expectNoTour(page);
});

test('replay from the guide and the account menu; auto-lock ends a running tour', async ({ page }) => {
  await signIn(page);
  await createVault(page);
  await addLogin(page, 'Hộp thư Sao Mai', 'https://mail.saomai.example', 'an.nguyen', 'Kho-Bau-Rat-Dai-4471');

  // From the guide screen: it goes to the list and starts.
  await page.getByRole('navigation', { name: 'Thanh bên' }).getByRole('button', { name: 'Hướng dẫn sử dụng' }).click();
  await page.getByRole('button', { name: 'Bắt đầu vòng giới thiệu' }).click();
  await expect(step(page, 'welcome')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
  await page.getByRole('button', { name: 'Bỏ qua' }).click();
  await expect(tourPopover(page)).toHaveCount(0);

  // From the account menu, with an item open: the tour closes it and runs over the list.
  await page.getByRole('button', { name: /Hộp thư Sao Mai/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Hộp thư Sao Mai' })).toBeVisible();
  await page.getByRole('button', { name: /^Tài khoản:/ }).click();
  await page.getByRole('menuitem', { name: 'Xem lại vòng giới thiệu' }).click();
  await expect(step(page, 'welcome')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(step(page, 'nav')).toBeVisible();

  // The vault locks itself after 15 idle minutes; the tour goes with it and the lock screen works.
  await page.clock.install();
  await page.keyboard.press('ArrowRight'); // activity: the idle timer is now on the test clock
  await expect(step(page, 'add')).toBeVisible();
  await page.clock.fastForward('16:00');
  await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  await expect(tourPopover(page)).toHaveCount(0);
  await expect(spotlight(page)).toHaveCount(0);
  await page.getByLabel('Master password').fill(MASTER);
  await page.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.clock.fastForward('00:05');
  await expect(tourPopover(page)).toHaveCount(0); // it was seen long ago
});

test('on a phone the steps adapt: the sidebar steps point at the menu button, the popover stays on screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await createVault(page, MASTER, { tour: 'keep' });
  const targets: Record<string, string> = { nav: 'Danh mục', health: 'Danh mục', account: 'Thêm thao tác', guide: 'Thêm thao tác' };
  for (const [i, id] of STEPS.entries()) {
    await expect(step(page, id)).toBeVisible();
    await expect(tourPopover(page)).toContainText(`${i + 1}/${STEPS.length}`);
    await expectWellPlaced(page);
    const name = targets[id];
    if (name) {
      // The spotlight sits on the header button that stands in for the hidden sidebar.
      await expect(async () => {
        const lit = (await spotlight(page).boundingBox())!;
        const button = (await page.locator(`button[aria-label="${name}"]`).boundingBox())!;
        expect(Math.abs(lit.x + lit.width / 2 - (button.x + button.width / 2))).toBeLessThan(4);
        expect(Math.abs(lit.y + lit.height / 2 - (button.y + button.height / 2))).toBeLessThan(4);
      }).toPass({ timeout: 5000 });
    }
    if (i < STEPS.length - 1) await page.getByRole('button', { name: 'Tiếp' }).click();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const saved = settingsSaved(page);
  await page.getByRole('button', { name: 'Xong' }).click();
  await saved;
  await expect(page.getByRole('searchbox')).toBeVisible();
});
