import { type BrowserContext, type Page, expect, test } from '@playwright/test';
import { createVault, resetDb, signIn, unlock } from './helpers';

// The landing page is real HTML in index.html (apps/web/vite.config.ts): a visitor sees it before
// any script has run, the app takes over without anything moving, and someone who is signed in
// never sees it. These run against whatever E2E_BASE_URL serves: the dev server, or the built
// site behind the production Caddyfile.

const TITLE = 'Mật khẩu của bạn, chỉ bạn đọc được.';
const APP_BUNDLE = /\/src\/main\.tsx(\?|$)|\/assets\/index-[^/]+\.js$/;

test.beforeEach(() => resetDb());

/**
 * Watches the page from its first frame and records, per animation frame, what a person could
 * see: the landing headline, the splash, and anything that reads as "loading".
 */
async function watch(ctx: BrowserContext) {
  await ctx.addInitScript(() => {
    const seen = { landing: 0, splash: 0, busy: 0, frames: 0 };
    (window as unknown as { __seen: typeof seen }).__seen = seen;
    const shown = (el: Element | null) => !!el && (el as HTMLElement).getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const tick = () => {
      seen.frames++;
      if ([...document.querySelectorAll('h1')].some((h) => shown(h) && /chỉ bạn đọc được|readable only by you/.test(h.textContent ?? ''))) seen.landing++;
      if ([...document.querySelectorAll('[role="status"]')].some((s) => shown(s) && !!s.querySelector('.olk-logo'))) seen.splash++;
      if ([...document.querySelectorAll('[aria-busy="true"], [role="progressbar"], .animate-spin, .animate-pulse')].some(shown)) seen.busy++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
const seen = (page: Page) => page.evaluate(() => (window as unknown as { __seen: { landing: number; splash: number; busy: number; frames: number } }).__seen);
/** The app has replaced the ready-made HTML in #root. */
const booted = (page: Page) => expect.poll(() => page.evaluate(() => document.querySelector('#root > [data-static]') === null && document.querySelector('#root')!.childElementCount > 0)).toBe(true);

/** Holds the app's script back until `release()`, so a test can look at the page the HTML alone gives. */
async function holdApp(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route(APP_BUNDLE, async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

const boxes = (page: Page) =>
  page.evaluate(() => {
    const pick = ['header', 'h1', 'main form button', '#features h2', '#features > div > div > div:nth-child(9)', '#security ol', '#extension h2', '#self-host pre', 'details:last-of-type', 'footer'];
    // The landing page on screen: one of the ready-made blocks before the app starts, #root's own child after.
    const ready = [...document.querySelectorAll('#root > [data-static="landing"]')].find((e) => e.querySelector('h1')!.getClientRects().length > 0);
    const root = ready ?? document.querySelector('#root')!;
    return {
      scrollY: window.scrollY,
      height: document.documentElement.scrollHeight,
      rects: pick.map((sel) => {
        const el = root.querySelector(sel);
        if (!el) return `${sel}: missing`;
        const r = el.getBoundingClientRect();
        return `${sel}: ${r.x.toFixed(1)},${r.y.toFixed(1)} ${r.width.toFixed(1)}x${r.height.toFixed(1)}`;
      }),
    };
  });

test('without JavaScript the landing page is complete: content, logo, links, metadata', async ({ browser }) => {
  for (const scheme of ['light', 'dark'] as const) {
    const ctx = await browser.newContext({ javaScriptEnabled: false, colorScheme: scheme });
    const page = await ctx.newPage();
    const res = await page.goto('/');
    const html = await res!.text();
    // In the HTML itself, not put there by a script.
    expect(html).toContain(TITLE);
    expect(html).toMatch(/<meta property="og:image" content="https?:\/\/[^"]+\/social\.png"/);
    expect(html).toMatch(/<meta name="description" content="[^"]{60,}"/);
    await expect(page).toHaveTitle(/One Last Key — /);

    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1); // the English copy and the splash stay hidden
    await expect(page.getByRole('heading', { name: 'Mọi thứ bạn cần ở một trình quản lý mật khẩu' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Máy chủ không đọc được mật khẩu của bạn' })).toBeVisible();
    await expect(page.getByText('Máy chủ chỉ giữ bản mã').first()).toBeVisible();
    await expect(page.getByText(/Nếu quên master password/)).toBeVisible();
    await expect(page.getByText(/cần bật JavaScript/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Điều khoản & quyền riêng tư' })).toHaveAttribute('href', '/privacy');
    await expect(page.getByRole('main').getByRole('button', { name: 'Đăng nhập' }).first()).toBeVisible();

    // Styled (the stylesheet does not wait for the app) and in the system's theme, logo included.
    const look = await page.evaluate(() => {
      const logo = [...document.querySelectorAll<HTMLImageElement>('header .olk-logo img')].filter((i) => i.getClientRects().length > 0);
      return { bg: getComputedStyle(document.body).backgroundColor, font: getComputedStyle(document.body).fontFamily, logos: logo.map((i) => [i.currentSrc.includes('tile-dark'), i.complete && i.naturalWidth > 0]) };
    });
    expect(look.font).toContain('Inter');
    expect(look.bg).toBe(scheme === 'dark' ? 'rgb(13, 17, 23)' : 'rgb(244, 245, 247)');
    expect(look.logos).toEqual([[scheme === 'light', true]]); // the dark tile on light, the light tile on dark; loaded
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await ctx.close();
  }
});

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`a signed-out visitor sees the landing page at once, with no loading state and no shift when the app takes over (${viewport.width}px)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport });
    await watch(ctx);
    const page = await ctx.newPage();
    const release = await holdApp(page);
    await page.goto('/', { waitUntil: 'commit' });

    // The HTML alone: the app's script has not run.
    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.querySelector('#root > [data-static]') !== null)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 700));
    const before = await boxes(page);
    const shotBefore = await page.screenshot();
    expect(before.rects.join('\n')).not.toContain('missing');

    release();
    await booted(page);
    await page.waitForTimeout(1500); // the silent session check has answered "signed out" by now
    const after = await boxes(page);
    expect(after).toEqual(before);
    expect((await page.screenshot()).equals(shotBefore)).toBe(true);

    const s = await seen(page);
    expect(s.frames).toBeGreaterThan(20);
    expect(s.busy).toBe(0);
    expect(s.splash).toBe(0);
    expect(s.landing).toBeGreaterThan(20);
    expect(await page.evaluate(() => localStorage.getItem('olk.session'))).toBeNull();
    await ctx.close();
  });
}

test('the sign-in button works once the app runs, and is not lost when pressed before that', async ({ page }) => {
  // Before the app has loaded: the button is a form to /signin, where the app starts the sign-in.
  const release = await holdApp(page);
  await page.goto('/', { waitUntil: 'commit' });
  await page.getByRole('main').getByRole('button', { name: 'Đăng nhập' }).first().click();
  await expect(page).toHaveURL(/\/signin\??$/);
  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeHidden(); // /signin shows the splash, not the landing page
  release();
  await expect(page.locator('#username')).toBeVisible();
  expect(new URL(page.url()).pathname).toContain('/realms/onelastkey/');

  // With the app running: straight to Keycloak, no detour.
  await page.unroute(APP_BUNDLE);
  await page.goto('/');
  await booted(page);
  const hops: string[] = [];
  page.on('framenavigated', (f) => f === page.mainFrame() && hops.push(new URL(f.url()).pathname));
  await page.getByRole('main').getByRole('button', { name: 'Đăng nhập' }).first().click();
  await expect(page.locator('#username')).toBeVisible();
  expect(hops).not.toContain('/signin');
});

test('a returning signed-in visitor never sees the landing page: splash, then the unlock screen', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signIn(page);
  await createVault(page);
  // The hint is a bare flag: nothing about the account.
  expect(await page.evaluate(() => localStorage.getItem('olk.session'))).toBe('1');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('dev@example.com');

  await watch(ctx);
  for (const path of ['/', '/logins']) {
    const release = await holdApp(page);
    await page.goto(path, { waitUntil: 'commit' });
    // The HTML alone already shows the splash: the logo in the frame of the unlock screen.
    await expect(page.locator('[data-static="splash"] [role="status"]')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeHidden();
    const logoBefore = await page.locator('[data-static="splash"] header .olk-logo').boundingBox();
    release();
    await expect(page.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
    expect(await page.locator('header .olk-logo').boundingBox()).toEqual(logoBefore); // the frame did not move
    const s = await seen(page);
    expect(s.landing).toBe(0);
    expect(s.busy).toBe(0);
    await page.unroute(APP_BUNDLE);
  }
  // The deep link survived sign-in state restoration.
  await unlock(page);
  await expect(page).toHaveURL(/\/logins$/);

  // Signing out removes the hint, so the next visit is the landing page again, at once.
  await page.getByRole('button', { name: /Tài khoản/ }).first().click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('olk.session'))).toBeNull();
  await ctx.close();
});

test('a wrong hint corrects itself: stale → splash then landing; missing → landing then unlock', async ({ browser }) => {
  // Stale: the flag says "signed in" but the identity session is gone.
  const stale = await browser.newContext();
  await stale.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('olk.session', '1');
      sessionStorage.setItem('seeded', '1');
    }
  });
  const a = await stale.newPage();
  const release = await holdApp(a);
  await a.goto('/', { waitUntil: 'commit' });
  await expect(a.locator('[data-static="splash"] [role="status"]')).toBeVisible();
  release();
  await expect(a.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
  await expect.poll(() => a.evaluate(() => localStorage.getItem('olk.session'))).toBeNull();
  await stale.close();

  // Missing: signed in at Keycloak, but this browser's storage was cleared.
  const ctx = await browser.newContext();
  const b = await ctx.newPage();
  await signIn(b);
  await createVault(b);
  await b.evaluate(() => localStorage.removeItem('olk.session'));
  await b.goto('/');
  await expect(b.getByRole('heading', { name: 'Mở khóa kho' })).toBeVisible();
  expect(await b.evaluate(() => localStorage.getItem('olk.session'))).toBe('1');
  await ctx.close();
});

test('deep links for a signed-out visitor: no landing flash before the app decides, and the terms page opens', async ({ browser }) => {
  const ctx = await browser.newContext();
  await watch(ctx);
  const page = await ctx.newPage();
  const release = await holdApp(page);
  await page.goto('/settings/security', { waitUntil: 'commit' });
  await expect(page.locator('[data-static="splash"] [role="status"]')).toBeVisible();
  expect((await seen(page)).landing).toBe(0);
  release();
  // Signed out everywhere means the landing page, once the app knows.
  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
  await page.unroute(APP_BUNDLE);

  await page.goto('/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Điều khoản & quyền riêng tư' })).toBeVisible();
  expect((await seen(page)).landing).toBe(0);
  await ctx.close();
});

test('English and dark are right on the first frame for people who chose them', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'light' });
  await ctx.addInitScript(() => {
    localStorage.setItem('lang', 'en');
    localStorage.setItem('theme', 'dark');
  });
  const page = await ctx.newPage();
  const release = await holdApp(page);
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.getByRole('heading', { level: 1, name: 'Your passwords, readable only by you.' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(13, 17, 23)');
  const before = await page.getByRole('heading', { level: 1 }).boundingBox();
  release();
  await booted(page);
  expect(await page.getByRole('heading', { level: 1, name: 'Your passwords, readable only by you.' }).boundingBox()).toEqual(before);
  await ctx.close();
});
