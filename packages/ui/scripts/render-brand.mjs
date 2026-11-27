// Regenerates every brand asset from packages/ui/src/brand.ts:
//   node --experimental-strip-types packages/ui/scripts/render-brand.mjs
// SVGs are written directly; PNGs and the .ico are rasterised with the Chromium that Playwright (e2e) installs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { BRAND_LOCKED, tileSvg } from '../src/brand.ts';

const repo = resolve(import.meta.dirname, '../../..');
const out = (p, data) => {
  const file = resolve(repo, p);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  console.log('wrote', p);
};

out('apps/web/public/favicon.svg', tileSvg() + '\n');
out('deploy/keycloak-prod/themes/onelastkey/login/resources/img/logo.svg', tileSvg() + '\n');

const { chromium } = createRequire(resolve(repo, 'e2e/package.json'))('@playwright/test');
const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function png(size, mark) {
  // Small sizes get a larger mark so the keyhole survives.
  const scale = size <= 16 ? 0.88 : size <= 32 ? 0.8 : 0.74;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${tileSvg(`width="${size}" height="${size}"`, scale, mark)}`);
  return page.screenshot({ omitBackground: true, type: 'png' });
}

const pngs = {};
for (const size of [16, 32, 48, 128]) {
  pngs[size] = await png(size);
  out(`apps/extension/public/icons/icon-${size}.png`, pngs[size]);
}
// The toolbar icon while the vault is locked.
for (const size of [16, 32]) out(`apps/extension/public/icons/icon-locked-${size}.png`, await png(size, BRAND_LOCKED));
out('apps/web/public/apple-touch-icon.png', await png(180));
await browser.close();

// An .ico that embeds the 16/32/48 PNGs (valid since Windows Vista; what browsers read).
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
out('deploy/keycloak-prod/themes/onelastkey/login/resources/img/favicon.ico', ico([16, 32, 48].map((s) => [s, pngs[s]])));
