// Writes sites/twofa.html: a made-up "turn on two-step verification" page showing a TOTP setup QR code
// (invented service and key), for e2e/ext-add-code.spec.ts. Run: node e2e/fixtures/make-twofa-site.mjs
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../apps/web/package.json', import.meta.url));
const qrcode = require('qrcode-generator');

export const URI = 'otpauth://totp/Sample%20Forge:octo@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Sample%20Forge';
const qr = qrcode(0, 'M');
qr.addData(URI, 'Byte');
qr.make();
const svg = qr.createSvgTag({ cellSize: 5, margin: 4, scalable: false });
writeFileSync(
  new URL('../sites/twofa.html', import.meta.url),
  `<!doctype html><meta charset="utf-8"><title>Bật xác thực hai bước</title>
<style>body{font-family:sans-serif;max-width:520px;margin:40px auto}#qr{display:inline-block;background:#fff;margin:16px 0}input{display:block;padding:8px;margin:6px 0}</style>
<h1>Bật xác thực hai bước</h1>
<p>Quét mã này bằng ứng dụng xác thực, rồi nhập mã 6 số.</p>
<div id="qr">${svg}</div>
<form><label for="code">Mã xác thực</label><input id="code" name="otp" autocomplete="one-time-code" inputmode="numeric" maxlength="6"><button type="button">Xác nhận</button></form>
`,
);
console.log(URI);
