// Writes google-transfer.png: a Google Authenticator "Transfer accounts" QR code with two invented
// accounts (no real service or key), for e2e/authenticator.spec.ts. Run: node e2e/fixtures/make-google-transfer.mjs
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../apps/web/package.json', import.meta.url));
const qrcode = require('qrcode-generator');
const sharp = (await import('sharp')).default;

const varint = (n) => { const o = []; do { let b = n & 0x7f; n = Math.floor(n / 128); if (n) b |= 0x80; o.push(b); } while (n); return o; };
const field = (no, v) => typeof v === 'number' ? [...varint(no << 3), ...varint(v)] : (() => { const b = typeof v === 'string' ? [...Buffer.from(v)] : v; return [...varint((no << 3) | 2), ...varint(b.length), ...b]; })();
const otp = (secret, name, issuer) => [...field(1, [...Buffer.from(secret)]), ...field(2, name), ...field(3, issuer), ...field(4, 1), ...field(5, 1), ...field(6, 2)];
const accounts = [otp('Hello!\xde\xad\xbe\xef'.split('').map((c) => c.charCodeAt(0)), 'Code Forge:octo@example.com', 'Code Forge'), otp([...Buffer.from('another-test-key-01')], 'Sample Bank:jamie', 'Sample Bank')];
const payload = Buffer.from([...accounts.flatMap((a) => field(1, a)), ...field(2, 1), ...field(3, 1), ...field(4, 0), ...field(5, 42)]);
const uri = `otpauth-migration://offline?data=${encodeURIComponent(payload.toString('base64'))}`;

const qr = qrcode(0, 'M');
qr.addData(uri, 'Byte');
qr.make();
const n = qr.getModuleCount(), scale = 8, quiet = 4, size = (n + quiet * 2) * scale;
const px = Buffer.alloc(size * size, 255);
for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c))
  for (let y = 0; y < scale; y++) px.fill(0, ((r + quiet) * scale + y) * size + (c + quiet) * scale, ((r + quiet) * scale + y) * size + (c + quiet + 1) * scale);
writeFileSync(new URL('./google-transfer.png', import.meta.url), await sharp(px, { raw: { width: size, height: size, channels: 1 } }).png().toBuffer());
console.log(uri);
