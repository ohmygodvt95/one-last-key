import { type BrowserContext, type Page, expect, test } from '@playwright/test';
import { createVault, resetDb, signIn, unlock } from './helpers';
import { landingEs } from '../apps/web/src/locales/es';
import { landingJa } from '../apps/web/src/locales/ja';

// The landing page is real HTML in index.html (apps/web/vite.config.ts): a visitor sees it before
// any script has run, the app takes over without anything moving, and someone who is signed in
// never sees it. These run against whatever E2E_BASE_URL serves: the dev server, or the built
// site behind the production Caddyfile.

const TITLE = 'Chiếc chìa khóa cuối cùng bạn cần.';
const TITLE_EN = 'The last key you’ll ever need.';
const CTA = 'Nhận chìa khóa của bạn';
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
      if ([...document.querySelectorAll('h1')].some((h) => shown(h) && /cuối cùng bạn cần|last key you/.test(h.textContent ?? ''))) seen.landing++;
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

/** The screenshots on screen have arrived (they load lazily; their boxes are reserved either way). */
const picturesLoaded = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLImageElement>('img')]
          .filter((i) => {
            const r = i.getBoundingClientRect();
            return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;
          })
          .every((i) => i.complete && i.naturalWidth > 0),
      ),
    )
    .toBe(true);

const boxes = (page: Page) =>
  page.evaluate(() => {
    const pick = ['header', 'h1', 'main form button', 'main section:first-of-type picture img', '#features h2', '#features > div > div:nth-child(3)', '#how ol', '#extension h2', '#security ul', '#free li:nth-child(2)', 'details:last-of-type', 'footer'];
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
    await expect(page.getByRole('heading', { name: 'Chỉ bạn giữ chìa khóa' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cách hoạt động' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Được xây để chúng tôi không bao giờ thấy bí mật của bạn.' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Miễn phí, đủ mọi tính năng.' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Nhớ một. Quên phần còn lại.' })).toBeVisible();
    await expect(page.getByText('Miễn phí. Không cần thẻ thanh toán.').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Xem cách hoạt động' })).toHaveAttribute('href', '#how');
    await expect(page.getByText('Máy chủ chỉ giữ bản mã').first()).toBeVisible();
    await expect(page.getByText(/Nếu quên master password/)).toBeVisible();
    await expect(page.getByText(/cần bật JavaScript/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Điều khoản & quyền riêng tư' })).toHaveAttribute('href', '/privacy');
    await expect(page.getByRole('main').getByRole('button', { name: CTA }).first()).toBeVisible();
    // Not "open source", nothing about running it yourself or teams; every link stays on this site, but the
    // extension's page on the Chrome Web Store, the video on YouTube and the source on GitHub, which open in their own tab.
    const body = html.slice(html.indexOf('<body'));
    expect(body).not.toMatch(/open.?source|mã nguồn mở|self.?host|tự host|for teams|share access/i);
    const STORE = 'https://chromewebstore.google.com/detail/one-last-key/mempjfbmfkmmclhkkimildfjnliingbn';
    const VIDEO = 'https://www.youtube.com/watch?v=60y-wdzLPcA';
    const SOURCE = 'https://github.com/ohmygodvt95/one-last-key';
    for (const [, href] of body.matchAll(/<a [^>]*href="([^"]*)"/g)) if (href !== STORE && href !== VIDEO && href !== SOURCE) expect(href).toMatch(/^(#|\/)/);
    await expect(page.getByRole('link', { name: 'Xem mã nguồn trên GitHub' }).first()).toHaveAttribute('href', SOURCE);
    await expect(page.getByRole('link', { name: 'Phát video giới thiệu One Last Key' })).toHaveAttribute('href', VIDEO);
    await expect(page.getByRole('link', { name: 'Cài từ Chrome Web Store' }).first()).toHaveAttribute('href', STORE);

    // Screenshots: files of their own (not inlined), each with its size, in the colour scheme of the page.
    expect(body).not.toContain('src="data:image');
    const shots = await page.evaluate(async () => {
      const all = [...document.querySelectorAll<HTMLImageElement>('[data-static="landing"][lang="vi"] picture > img')];
      const shown = all.filter((i) => i.getClientRects().length > 0);
      for (const i of shown) {
        i.loading = 'eager'; // do not depend on how far the page has been scrolled
        await i.decode().catch(() => {});
      }
      return {
        sized: all.every((i) => Number(i.getAttribute('width')) > 0 && Number(i.getAttribute('height')) > 0 && !!i.getAttribute('alt') !== !!i.closest('[aria-hidden="true"]')),
        total: all.length,
        shown: shown.map((i) => [/-(light|dark)@[12]x\.(avif|webp)/.exec(i.currentSrc)?.[1], i.naturalWidth > 0, Math.abs(i.clientWidth / i.clientHeight - i.naturalWidth / i.naturalHeight) < 0.01]),
      };
    });
    expect(shots.total).toBe(16); // 8 pictures (the popup twice), light and dark
    expect(shots.sized).toBe(true);
    expect(shots.shown.length).toBeGreaterThanOrEqual(5);
    for (const s of shots.shown) expect(s).toEqual([scheme, true, true]);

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
    await picturesLoaded(page);
    const before = await boxes(page);
    // Pixels are compared with the scroll-driven motion at rest: an element caught halfway through
    // its reveal sits on a fraction of a pixel and is not drawn identically twice. Boxes are
    // compared with the motion on.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const shotBefore = await page.screenshot();
    expect(before.rects.join('\n')).not.toContain('missing');

    release();
    await booted(page);
    await page.waitForTimeout(1500); // the silent session check has answered "signed out" by now
    await picturesLoaded(page);
    expect((await page.screenshot()).equals(shotBefore)).toBe(true);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const after = await boxes(page);
    expect(after).toEqual(before);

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
  await page.getByRole('main').getByRole('button', { name: CTA }).first().click();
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
  await page.getByRole('main').getByRole('button', { name: CTA }).first().click();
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
  await expect(page.getByRole('heading', { level: 1, name: TITLE_EN })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(13, 17, 23)');
  const before = await page.getByRole('heading', { level: 1 }).boundingBox();
  release();
  await booted(page);
  expect(await page.getByRole('heading', { level: 1, name: TITLE_EN }).boundingBox()).toEqual(before);
  await ctx.close();
});

test("without a saved choice, the browser's language picks the landing page on the first frame", async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'ja-JP' });
  const page = await ctx.newPage();
  const release = await holdApp(page);
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.getByRole('heading', { level: 1, name: landingJa.title })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('ja');
  release();
  await booted(page);
  await expect(page.getByRole('heading', { level: 1, name: landingJa.title })).toBeVisible();
  // Picked from the menu, a language sticks over the browser's.
  await page.getByRole('button', { name: /言語|Language/ }).first().click();
  await page.getByRole('menuitem', { name: 'Español' }).click();
  await expect(page.getByRole('heading', { level: 1, name: landingEs.title })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: landingEs.title })).toBeVisible();
  await ctx.close();
});
