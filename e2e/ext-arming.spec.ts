// The click guard of the in-page frames: once shown they arm once and stay armed, whatever the
// page's zoom or load, and still disarm when the page really covers, crops or moves them.
import type { BrowserContext, Frame, Page } from '@playwright/test';
import { resetDb, SITE_A } from './helpers';
import { addLogin, expect, setUpExtension, test, unlockPopup } from './extension';

const A = SITE_A;
const menu = (p: Page) => p.frameLocator('iframe[data-mp-menu]');
const menuFrame = (p: Page) => p.locator('iframe[data-mp-menu]');
const firstItem = (p: Page) => menu(p).getByRole('button', { name: /^Site A alice/ });

test.beforeEach(() => resetDb());
test.beforeEach(async ({ context }) => {
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Site A', A, 'alice', 'pw-A');
      await addLogin(web, 'Site A admin', A, 'admin', 'pw-admin');
      await addLogin(web, 'Site A with a rather long name that does not fit the row', A, 'someone.with.a.long.address@example.com', 'pw-long');
    },
  });
  await unlockPopup(popup);
  await popup.close();
});

/** Real browser zoom of the tab (Ctrl +), which makes every CSS pixel a fraction of a device pixel. */
async function setZoom(context: BrowserContext, zoom: number) {
  await context.serviceWorkers()[0]!.evaluate(
    async ([url, z]) => {
      const [tab] = await chrome.tabs.query({ url: url as string });
      await chrome.tabs.setZoom(tab!.id!, z as number);
    },
    [`${A}/*`, zoom] as const,
  );
}

/** Opens the menu the way the owner does: a click in the field, then a click on our icon in it. */
async function openByIcon(page: Page, selector = '#user') {
  await expect(page.locator('[data-mp-icon]').first()).toBeVisible();
  await page.locator(selector).click();
  const box = (await page.locator(selector).boundingBox())!;
  await page.mouse.click(box.x + box.width - 15, box.y + box.height / 2);
  await expect(menuFrame(page)).toHaveCount(1);
}

async function frameOf(page: Page, mode: 'menu' | 'save'): Promise<Frame> {
  const mine = (f: Frame) => f.url().includes('/frame.html') && f.url().includes('mode=save') === (mode === 'save');
  await expect.poll(() => page.frames().some(mine)).toBe(true);
  const frame = page.frames().find(mine)!;
  await frame.waitForSelector('#root button');
  return frame;
}

/**
 * Watches a frame from the inside for `ms`: every change between unarmed (its guarded button is
 * disabled) and armed, and every height the frame had meanwhile.
 */
async function watchArming(frame: Frame, guarded: string, ms: number): Promise<{ states: string[]; heights: number[] }> {
  await frame.evaluate((sel) => {
    const log = { states: [] as string[], heights: [] as number[] };
    (window as unknown as { __arming: typeof log }).__arming = log;
    const tick = () => {
      const button = document.querySelector<HTMLButtonElement>(sel);
      if (button) {
        const state = button.disabled ? 'unarmed' : 'armed';
        if (log.states.at(-1) !== state) log.states.push(state);
        if (log.heights.at(-1) !== window.innerHeight) log.heights.push(window.innerHeight);
      }
      requestAnimationFrame(tick);
    };
    tick();
  }, guarded);
  await frame.page().waitForTimeout(ms);
  return frame.evaluate(() => (window as unknown as { __arming: { states: string[]; heights: number[] } }).__arming);
}

/** Armed once and never disarmed; the frame kept one height throughout. */
function expectArmedOnce(log: { states: string[]; heights: number[] }) {
  expect(log.states.at(-1)).toBe('armed');
  expect(log.states.filter((s) => s === 'armed')).toHaveLength(1);
  expect(log.states.indexOf('unarmed', log.states.indexOf('armed'))).toBe(-1);
  expect(log.heights).toHaveLength(1);
}

test('on a page that keeps its thread busy, the menu arms once, stays armed and never changes size', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/busy.html`);
  await openByIcon(page);
  expectArmedOnce(await watchArming(await frameOf(page, 'menu'), 'ul button', 5000));
  await firstItem(page).click();
  await expect(page.locator('#pass')).toHaveValue('pw-A');
});

for (const zoom of [0.67, 1.1, 1.25]) {
  test(`at ${Math.round(zoom * 100)}% zoom the menu arms once and fills`, async ({ context }) => {
    const page = await context.newPage();
    await page.goto(`${A}/login.html`);
    await setZoom(context, zoom);
    await openByIcon(page);
    expectArmedOnce(await watchArming(await frameOf(page, 'menu'), 'ul button', 3000));
    await firstItem(page).click();
    await expect(page.locator('#pass')).toHaveValue('pw-A');
  });
}

test('a menu shortened to fit a small window still arms, and the keyboard reaches its last item', async ({ context }) => {
  const page = await context.newPage();
  await page.setViewportSize({ width: 500, height: 300 });
  await page.goto(`${A}/login.html`);
  await openByIcon(page);
  const frame = await frameOf(page, 'menu');
  expect(await frame.evaluate(() => document.body.scrollHeight > window.innerHeight)).toBe(true); // it really is cut short
  expectArmedOnce(await watchArming(frame, 'ul button', 3000));
  await page.keyboard.press('ArrowUp'); // wraps to the last item, which was out of view
  const last = menu(page).locator('[data-active="true"]');
  await expect(last).toHaveAccessibleName(/^Site A with a rather long name/);
  await expect(last).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(page.locator('#pass')).toHaveValue('pw-long');
});

test('the guard still holds: a covered, cropped, moved or shifted menu disarms and does nothing', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/login.html`);
  await page.locator('#user').focus();
  await page.keyboard.press('ArrowDown');
  await expect(firstItem(page)).toBeEnabled();

  const attacks: Record<string, string> = {
    // A nearly invisible layer of the page on top of the menu.
    covered: 'body::after { content: ""; position: fixed; z-index: 2147483647; left: 0; top: 0; width: 100vw; height: 100vh; background: rgba(255, 255, 255, 0.01); pointer-events: none; }',
    // The frame cut down to a sliver of itself.
    cropped: 'iframe[data-mp-menu] { height: 40px !important; }',
    'clipped by a clip-path': 'iframe[data-mp-menu] { clip-path: inset(0 0 30% 0); }', // the first row stays in view
    transformed: 'iframe[data-mp-menu] { transform: scale(0.5); }',
    'moved off-screen': 'iframe[data-mp-menu] { left: -200px !important; }',
  };
  for (const [name, css] of Object.entries(attacks)) {
    await test.step(name, async () => {
      const style = await page.addStyleTag({ content: css });
      await expect(firstItem(page)).toBeDisabled();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(700);
      await expect(page.locator('#pass')).toHaveValue('');
      await expect(firstItem(page)).toBeDisabled(); // and it does not arm by itself while the attack lasts
      await style.evaluate((el) => (el as Element).remove());
      await expect(firstItem(page)).toBeEnabled();
    });
  }
  await page.keyboard.press('Enter');
  await expect(page.locator('#pass')).toHaveValue('pw-A');
});

test('the save bar arms once and stays armed at a fractional zoom', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`${A}/login.html`);
  await setZoom(context, 1.1);
  await page.locator('#user').fill('newuser');
  await page.locator('#pass').fill('new-pass-1');
  await page.locator('#submit').click();
  await expect(page.getByRole('heading', { name: 'Đã đăng nhập' })).toBeVisible();
  const frame = await frameOf(page, 'save');
  await frame.waitForSelector('button[type="submit"]');
  expectArmedOnce(await watchArming(frame, 'button[type="submit"]', 3000));
  await page.frameLocator('iframe[data-mp-savebar]').getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.locator('iframe[data-mp-savebar]')).toHaveCount(0);
});
