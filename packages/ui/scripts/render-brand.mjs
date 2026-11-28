// Regenerates every brand asset from the two pieces of artwork the owner supplied
// (packages/ui/brand/artwork/logo-{dark,light}.png: a glossy key on a rounded tile):
//   pnpm --filter @my-password/ui brand
// Nothing is redrawn: the artwork is cropped to its tile, resampled (Lanczos) and, for the
// locked toolbar icon, desaturated. sharp does the pixels; the social image alone is laid out
// in HTML and photographed with the Chromium that Playwright (e2e) installs — pass --no-social
// to skip it when no browser is installed.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';

const repo = resolve(import.meta.dirname, '../../..');
const out = (p, data) => {
  const file = resolve(repo, p);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  console.log('wrote', p, `${data.length} B`);
};

const MASTER = 1024;

/**
 * The tile alone, square, edge to edge. The two files do not agree on where the tile sits
 * (1073×1070 at 90,86 in one, 1047×1060 at 103,95 in the other) and both stop at alpha 253:
 * crop each to its own tile, stretch alpha to full, and bring both to the same square, so the
 * variants have identical bounds and can be swapped without anything moving.
 */
async function master(variant) {
  const { data, info } = await sharp(resolve(repo, `packages/ui/brand/artwork/logo-${variant}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let x0 = w, y0 = h, x1 = 0, y1 = 0, top = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = data[(y * w + x) * 4 + 3];
      if (a > top) top = a;
      if (a < 128) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  for (let i = 3; i < data.length; i += 4) data[i] = Math.min(255, Math.round((data[i] * 255) / top));
  return sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 })
    .resize(MASTER, MASTER, { fit: 'fill', kernel: 'lanczos3' })
    .png()
    .toBuffer();
}

const masters = { dark: await master('dark'), light: await master('light') };
// The toolbar icon while the vault is locked: the same artwork without its colour, the key dimmed.
masters.locked = await sharp(masters.dark).greyscale().linear(0.62, 6).toColourspace('srgb').png().toBuffer();

/** One square image: the tile at `size` minus `pad` on every side. Small sizes get a light unsharp mask. */
function tile(variant, size, { pad = 0 } = {}) {
  const inner = size - 2 * pad;
  let img = sharp(masters[variant]).resize(inner, inner, { kernel: 'lanczos3' });
  if (inner <= 20) img = img.sharpen({ sigma: 0.5, m1: 0.6, m2: 1.4 });
  else if (inner <= 64) img = img.sharpen({ sigma: 0.6, m1: 0.4, m2: 1 });
  if (pad) img = img.extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } });
  return img;
}
const png = (variant, size, opts) => tile(variant, size, opts).png({ compressionLevel: 9, effort: 10 }).toBuffer();
const webp = (variant, size, quality) => tile(variant, size).webp({ quality, alphaQuality: 100, effort: 6 }).toBuffer();

// An .ico that embeds PNGs (valid since Windows Vista; what browsers read).
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(([size, data]) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size, 0);
    e.writeUInt8(size, 1);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...images.map(([, d]) => d)]);
}

// --- In the UI (packages/ui/src/assets, bundled by Vite): the logo is at most 64 CSS px, so 192 px covers 3×.
out('packages/ui/src/assets/tile-dark.webp', await webp('dark', 192, 90));
out('packages/ui/src/assets/tile-light.webp', await webp('light', 192, 90));
// The icon inside form fields on other sites is inlined in the content script: 18 CSS px, so 48 px.
out('packages/ui/src/assets/field-icon.webp', await webp('dark', 48, 80));

// --- Extension. Toolbar and menu sizes fill the square; the 128 px store icon keeps the 16 px
// transparent margin the Chrome Web Store asks for (96 px of artwork).
const small = {};
for (const size of [16, 32, 48]) {
  small[size] = await png('dark', size);
  out(`apps/extension/public/icons/icon-${size}.png`, small[size]);
}
out('apps/extension/public/icons/icon-128.png', await png('dark', 128, { pad: 16 }));
for (const size of [16, 32]) out(`apps/extension/public/icons/icon-locked-${size}.png`, await png('locked', size));

// --- Web vault.
const favicon = ico([16, 32, 48].map((s) => [s, small[s]]));
out('apps/web/public/favicon.ico', favicon);
out('apps/web/public/icon-192.png', await png('dark', 192));
out('apps/web/public/icon-512.png', await png('dark', 512));
// iOS wants an opaque square and rounds it itself: the tile's own colour runs to the edges.
const ink = await sharp(masters.dark).extract({ left: MASTER / 2, top: 40, width: 1, height: 1 }).raw().toBuffer();
const inkBg = { r: ink[0], g: ink[1], b: ink[2] };
out('apps/web/public/apple-touch-icon.png', await sharp(masters.dark).resize(180, 180, { kernel: 'lanczos3' }).flatten({ background: inkBg }).png({ compressionLevel: 9, effort: 10 }).toBuffer());

// --- Keycloak login theme (the header shows it at 32 CSS px).
out('deploy/keycloak-prod/themes/onelastkey/login/resources/img/logo.png', await png('dark', 96));
out('deploy/keycloak-prod/themes/onelastkey/login/resources/img/favicon.ico', favicon);

// --- Social preview (og:image), 1200×630.
if (!process.argv.includes('--no-social')) {
  const { chromium } = createRequire(resolve(repo, 'e2e/package.json'))('@playwright/test');
  const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const fonts = resolve(repo, 'packages/ui/node_modules/@fontsource-variable/inter/files');
  const font = (subset) => `data:font/woff2;base64,${readFileSync(resolve(fonts, `inter-${subset}-wght-normal.woff2`)).toString('base64')}`;
  const logo = `data:image/png;base64,${(await png('dark', 400)).toString('base64')}`;
  const rgb = `rgb(${inkBg.r} ${inkBg.g} ${inkBg.b})`;
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    @font-face{font-family:Inter;font-weight:100 900;src:url(${font('latin')}) format('woff2')}
    @font-face{font-family:Inter;font-weight:100 900;src:url(${font('vietnamese')}) format('woff2');unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB}
    html,body{margin:0}
    body{width:1200px;height:630px;box-sizing:border-box;padding:0 88px;display:flex;align-items:center;gap:64px;font-family:Inter,sans-serif;color:#f4f5f7;background:radial-gradient(900px 520px at 18% 50%,#2a2f3d,${rgb} 70%) ${rgb}}
    img{width:300px;height:300px;flex:none;filter:drop-shadow(0 24px 48px rgb(0 0 0/.45))}
    h1{margin:0;font-size:76px;font-weight:700;letter-spacing:-.03em;line-height:1.05}
    p{margin:24px 0 0;font-size:34px;line-height:1.35;color:#b9c0cc}
  </style><img src="${logo}" alt=""><div><h1>One Last Key</h1><p>Mật khẩu của bạn, chỉ bạn đọc được.<br>Mã hóa đầu cuối · Mã nguồn mở</p></div>`);
  await page.evaluate(() => document.fonts.ready);
  const shot = await page.screenshot({ type: 'png' });
  await browser.close();
  out('apps/web/public/social.png', await sharp(shot).png({ compressionLevel: 9, effort: 10, palette: true, quality: 95 }).toBuffer());
}
