import { SITE_A, resetDb } from './helpers';
import { addLogin, expect, setUpExtension, test, unlockPopup } from './extension';

test.beforeEach(() => resetDb());

// The field icon is the logo artwork, inlined in the content script as a data: image inside a
// closed shadow root. It must not depend on the page: not on its files, and not on its CSP.
test('the field icon shows the logo even on a page whose CSP allows no images', async ({ context }) => {
  const popup = await setUpExtension(context, { addItems: async (web) => addLogin(web, 'Site A', SITE_A, 'alice', 'pw-A-1234567') });
  await unlockPopup(popup);

  const shots: Buffer[] = [];
  for (const file of ['login.html', 'csp.html']) {
    const page = await context.newPage();
    const problems: string[] = [];
    page.on('console', (m) => /Content Security Policy|Refused to load/i.test(m.text()) && problems.push(m.text()));
    await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`Refused to load ${e.blockedURI.slice(0, 40)} (${e.violatedDirective})`)));
    await page.goto(`${SITE_A}/${file}`);
    const icon = page.locator('[data-mp-icon]').first();
    await expect(icon).toBeVisible();
    await page.waitForTimeout(500);
    expect(problems).toEqual([]);
    const box = (await icon.boundingBox())!;
    expect([box.width, box.height]).toEqual([22, 22]); // the hit area did not change with the artwork
    shots.push(await icon.screenshot());
    await page.close();
  }
  // Same pixels on the strict page as on the plain one (both fields are white): the image was painted.
  expect(shots[1]!.equals(shots[0]!)).toBe(true);
  // And it is a picture, not an empty box: far more bytes than a blank 22 px square compresses to.
  expect(shots[0]!.length).toBeGreaterThan(400);
});

// The menu's header is 40 px whatever is in it; the logo is an image now, so pin it.
test('the logo does not change the in-page menu header height', async ({ context }) => {
  const popup = await setUpExtension(context, { addItems: async (web) => addLogin(web, 'Site A', SITE_A, 'alice', 'pw-A-1234567') });
  await unlockPopup(popup);
  const page = await context.newPage();
  await page.goto(`${SITE_A}/login.html`);
  await page.locator('[data-mp-icon]').first().click();
  const frame = page.frameLocator('iframe[data-mp-menu]');
  const logo = frame.locator('.olk-logo').first();
  await expect(logo).toBeVisible();
  const header = logo.locator('xpath=..');
  expect((await header.boundingBox())!.height).toBe(40);
  expect(await logo.evaluate((el) => [...el.querySelectorAll('img')].filter((i) => i.getClientRects().length > 0).map((i) => [i.complete && i.naturalWidth > 0, i.getBoundingClientRect().width]))).toEqual([[true, 18]]);
});
