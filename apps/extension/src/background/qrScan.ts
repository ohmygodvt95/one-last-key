import { parseTotp } from '@my-password/core';
import jsQR from 'jsqr';
import { RpcError } from '../shared/messages';

/** A box in CSS pixels of the page's viewport. */
export type Rect = { x: number; y: number; width: number; height: number };
/** A 2FA key ready to save: `uri` is what gets stored, `issuer` and `account` come from the link when it has them. */
export type ReadKey = { uri: string; issuer: string; account: string };

const describe = (uri: string): ReadKey => {
  const p = parseTotp(uri);
  return { uri, issuer: p.issuer?.trim() ?? '', account: p.account?.trim() ?? '' };
};

/** The 2FA setup link a QR code carries, exactly as scanned; anything else is refused with the reason. */
export function readTotpText(text: string | null): ReadKey {
  if (!text) throw new RpcError('qr_not_found');
  const uri = text.trim();
  if (/^otpauth-migration:/i.test(uri)) throw new RpcError('qr_google_migration');
  if (!/^otpauth:\/\/totp\//i.test(uri)) throw new RpcError('qr_not_totp');
  try {
    return describe(uri);
  } catch {
    throw new RpcError('qr_not_totp');
  }
}

/** A key typed or pasted in the popup: a base32 secret (spaces and case do not matter) or an otpauth://totp link. */
export function normalizeKey(input: unknown): ReadKey {
  const raw = typeof input === 'string' ? input.trim() : '';
  const uri = /^otpauth:/i.test(raw) ? raw : raw.replace(/[\s-]+/g, '').toUpperCase();
  try {
    if (!uri) throw new Error('empty');
    return describe(uri);
  } catch {
    throw new RpcError('invalid_totp');
  }
}

/** The part of a screenshot (`imageWidth` × `imageHeight` pixels of a `viewportWidth` CSS px wide page) under a picked box. */
export function cropBox(r: Rect, viewportWidth: number, imageWidth: number, imageHeight: number): Rect | null {
  const scale = imageWidth / Math.max(1, viewportWidth);
  const x0 = Math.max(0, Math.round(r.x * scale));
  const y0 = Math.max(0, Math.round(r.y * scale));
  const x1 = Math.min(imageWidth, Math.round((r.x + r.width) * scale));
  const y1 = Math.min(imageHeight, Math.round((r.y + r.height) * scale));
  return x1 - x0 < 1 || y1 - y0 < 1 ? null : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** Larger screenshots are scaled down before decoding; a 2FA QR code stays readable at this size. */
const MAX_SIDE = 2400;

/**
 * The text of the QR code in a screenshot (or in the picked part of it), or null. Decoded here in the
 * service worker: the picture never leaves the device and the key never reaches the popup.
 * (Imported statically: a service worker cannot load modules with import().)
 */
export async function decodeScreenshot(png: Blob, area?: { rect: Rect; viewportWidth: number }): Promise<string | null> {
  const bitmap = await createImageBitmap(png);
  try {
    const box = area ? cropBox(area.rect, area.viewportWidth, bitmap.width, bitmap.height) : { x: 0, y: 0, width: bitmap.width, height: bitmap.height };
    if (!box) return null;
    // A small picked box is enlarged a little: the decoder needs a few pixels per module.
    const scale = Math.min(MAX_SIDE / Math.max(box.width, box.height), area ? 3 : 1);
    const w = Math.max(1, Math.round(box.width * scale));
    const h = Math.max(1, Math.round(box.height * scale));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.fillStyle = '#fff'; // pixel data, not UI: transparent parts must read as white
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, box.x, box.y, box.width, box.height, 0, 0, w, h);
    return jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'attemptBoth' })?.data || null;
  } finally {
    bitmap.close();
  }
}
