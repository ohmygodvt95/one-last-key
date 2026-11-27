import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseTotp } from '@my-password/core';
import { describe, expect, it } from 'vitest';
import { QrScanError, decodeQrPixels, scanTotpQr, totpFromQrText } from './qr';

const URI = 'otpauth://totp/Sao%20Mai:an.nguyen?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Sao%20Mai';

/** Paints the fixture's module matrix (an invented key) as RGBA pixels: `scale` px per module, 4 modules of margin. */
function pixels(scale: number, { invert = false } = {}) {
  const rows = readFileSync(join(import.meta.dirname, 'fixtures/totp-qr.txt'), 'utf8').trim().split('\n');
  const margin = 4;
  const side = (rows.length + margin * 2) * scale;
  const data = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const dark = rows[Math.floor(y / scale) - margin]?.[Math.floor(x / scale) - margin] === '#';
      const v = dark !== invert ? 0 : 255;
      data.set([v, v, v, 255], (y * side + x) * 4);
    }
  }
  return { data, side };
}
const codeOf = async (p: Promise<unknown> | (() => unknown)) => {
  try {
    await (typeof p === 'function' ? p() : p);
  } catch (e) {
    return e instanceof QrScanError ? e.code : e;
  }
  return 'no error';
};

describe('decodeQrPixels', () => {
  it('reads the otpauth link out of a QR picture, also light-on-dark', async () => {
    const a = pixels(4);
    expect(await decodeQrPixels(a.data, a.side, a.side)).toBe(URI);
    const b = pixels(3, { invert: true });
    expect(await decodeQrPixels(b.data, b.side, b.side)).toBe(URI);
  });
  it('returns null for a picture without a QR code', async () => {
    expect(await decodeQrPixels(new Uint8ClampedArray(64 * 64 * 4).fill(255), 64, 64)).toBeNull();
  });
});

describe('totpFromQrText', () => {
  it('accepts a 2FA setup link and returns it unchanged, usable as the item’s key', () => {
    expect(totpFromQrText(` ${URI}\n`)).toBe(URI);
    expect(parseTotp(totpFromQrText(URI))).toMatchObject({ issuer: 'Sao Mai', account: 'an.nguyen', digits: 6, period: 30 });
  });
  it('refuses everything else', async () => {
    for (const text of ['https://saomai.example', 'otpauth-migration://offline?data=AAAA', 'otpauth://hotp/x?secret=GEZDGNBVGY3TQOJQ', 'otpauth://totp/x?secret=!!!', 'javascript:alert(1)', '']) {
      expect(await codeOf(() => totpFromQrText(text))).toBe('not_totp');
    }
  });
});

describe('scanTotpQr', () => {
  it('refuses an oversized file without decoding it, and a file that is not a picture', async () => {
    expect(await codeOf(scanTotpQr({ size: 10 * 1024 * 1024 + 1 } as Blob))).toBe('too_large');
    (globalThis as { createImageBitmap?: unknown }).createImageBitmap = async () => Promise.reject(new Error('not an image'));
    expect(await codeOf(scanTotpQr(new Blob(['hello'], { type: 'text/plain' })))).toBe('not_image');
    delete (globalThis as { createImageBitmap?: unknown }).createImageBitmap;
  });
});
