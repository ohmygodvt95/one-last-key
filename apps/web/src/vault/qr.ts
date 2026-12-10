import { GoogleMigrationError, type ParsedImport, googleMigrationToImport, parseTotp } from '@my-password/core';

export const QR_MAX_BYTES = 10 * 1024 * 1024;
/** Larger pictures are scaled down before decoding: a QR code does not need more, and it bounds the work. */
const MAX_SIDE = 1600;

export type QrErrorCode = 'too_large' | 'not_image' | 'not_found' | 'not_totp';
export class QrScanError extends Error {
  constructor(public code: QrErrorCode) {
    super(`qr: ${code}`);
    this.name = 'QrScanError';
  }
}

/** The text of the QR code in RGBA pixels, or null. The decoder (jsqr) is loaded on first use. */
export async function decodeQrPixels(data: Uint8ClampedArray, width: number, height: number): Promise<string | null> {
  const { default: jsQR } = await import('jsqr');
  return jsQR(data, width, height, { inversionAttempts: 'attemptBoth' })?.data || null;
}

/** The 2FA setup link a QR code carries, exactly as scanned; anything else (a web address, an export of many keys) is refused. */
export function totpFromQrText(text: string): string {
  const uri = text.trim();
  if (!/^otpauth:\/\/totp\//i.test(uri)) throw new QrScanError('not_totp');
  try {
    parseTotp(uri);
  } catch {
    throw new QrScanError('not_totp');
  }
  return uri;
}

/**
 * The text of the QR code in a picture the person chose or pasted, or null if there is none.
 * Everything happens in this page: the image is drawn to an off-screen canvas and decoded locally, never uploaded.
 */
export async function readQrText(file: Blob): Promise<string | null> {
  if (file.size > QR_MAX_BYTES) throw new QrScanError('too_large');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new QrScanError('not_image');
  }
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new QrScanError('not_image');
    ctx.fillStyle = '#fff'; // pixel data, not UI: a transparent screenshot must decode as dark-on-white
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    return await decodeQrPixels(ctx.getImageData(0, 0, w, h).data, w, h);
  } finally {
    bitmap.close();
  }
}

/** Reads a 2FA setup QR code from a picture: its otpauth://totp link, or a QrScanError. */
export async function scanTotpQr(file: Blob): Promise<string> {
  const text = await readQrText(file);
  if (!text) throw new QrScanError('not_found');
  return totpFromQrText(text);
}

export class QrImportError extends Error {
  constructor(public code: 'not_found' | 'not_migration', public file: string) {
    super(`qr import: ${code} in ${file}`);
    this.name = 'QrImportError';
  }
}

/** One import from the Google Authenticator transfer QR codes read from the chosen pictures, in order. */
export function googleImportFromQrTexts(pictures: { name: string; text: string | null }[]): ParsedImport {
  for (const p of pictures) {
    if (!p.text) throw new QrImportError('not_found', p.name);
    try {
      googleMigrationToImport([p.text]);
    } catch (e) {
      if (e instanceof GoogleMigrationError) throw new QrImportError('not_migration', p.name);
      throw e;
    }
  }
  return googleMigrationToImport(pictures.map((p) => p.text!));
}

/** The first image among pasted or dropped clipboard items, if any. */
export function imageFromClipboard(data: DataTransfer | null): File | null {
  for (const item of Array.from(data?.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  return null;
}
