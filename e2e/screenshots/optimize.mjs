// Second half of `pnpm screenshots`: turns the PNGs that landing.shots.ts left in .raw (taken at
// 2 device pixels per CSS pixel) into the files the landing page ships:
//   apps/web/src/screens/shots/{name}-{light|dark}@{1|2}x.{avif|webp}  and  shots.json (CSS sizes).
// A separate plain Node script because sharp cannot be loaded inside Playwright's test runner.
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const RAW = resolve(import.meta.dirname, '.raw');
const OUT = resolve(import.meta.dirname, '../../apps/web/src/screens/shots');

const pngs = readdirSync(RAW).filter((f) => f.endsWith('.png')).sort();
if (!pngs.length) throw new Error(`no screenshots in ${RAW}: run landing.shots.ts first`);
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (/\.(avif|webp|json)$/.test(f)) rmSync(join(OUT, f));

const sizes = {};
let total = 0;
for (const file of pngs) {
  const [, name, scheme] = /^(.+)-(light|dark)\.png$/.exec(file);
  const png = readFileSync(join(RAW, file));
  const meta = await sharp(png).metadata();
  const width = Math.floor(meta.width / 2);
  const height = Math.floor(meta.height / 2);
  if (sizes[name] && (sizes[name].width !== width || sizes[name].height !== height)) throw new Error(`${name}: light and dark differ in size`);
  sizes[name] = { width, height };
  const even = await sharp(png).extract({ left: 0, top: 0, width: width * 2, height: height * 2 }).toBuffer();
  for (const [suffix, w] of [['@1x', width], ['@2x', width * 2]]) {
    const img = sharp(even).resize(w, null, { kernel: 'lanczos3' });
    for (const [ext, data] of [
      ['avif', await img.clone().avif({ quality: 58, effort: 7, chromaSubsampling: '4:4:4' }).toBuffer()],
      ['webp', await img.clone().webp({ quality: 82, effort: 6, smartSubsample: true }).toBuffer()],
    ]) {
      const out = `${name}-${scheme}${suffix}.${ext}`;
      writeFileSync(join(OUT, out), data);
      total += data.length;
      console.log(out.padEnd(34), `${(data.length / 1024).toFixed(1)} KiB`);
    }
  }
}
writeFileSync(join(OUT, 'shots.json'), `${JSON.stringify(sizes, null, 2)}\n`);
console.log(`${Object.keys(sizes).length} screenshots, ${readdirSync(OUT).length - 1} files, ${(total / 1024).toFixed(0)} KiB in ${OUT}`);
if (process.env.SHOT_RAW_DIR) {
  mkdirSync(process.env.SHOT_RAW_DIR, { recursive: true });
  for (const f of pngs) writeFileSync(join(process.env.SHOT_RAW_DIR, f), readFileSync(join(RAW, f)));
}
if (!statSync(join(OUT, 'shots.json')).size) throw new Error('shots.json is empty');
rmSync(RAW, { recursive: true, force: true });
