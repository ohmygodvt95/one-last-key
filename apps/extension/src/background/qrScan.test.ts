import { describe, expect, it } from 'vitest';
import { cropBox, normalizeKey, readTotpText } from './qrScan';

describe('readTotpText', () => {
  it('keeps a 2FA setup link as scanned, with who issued it and for which account', () => {
    const uri = 'otpauth://totp/GitHub:octo?secret=JBSWY3DPEHPK3PXP&issuer=GitHub';
    expect(readTotpText(uri)).toEqual({ uri, issuer: 'GitHub', account: 'octo' });
  });

  it('says why a QR code cannot be used', () => {
    expect(() => readTotpText(null)).toThrow(expect.objectContaining({ code: 'qr_not_found' }));
    expect(() => readTotpText('https://example.com')).toThrow(expect.objectContaining({ code: 'qr_not_totp' }));
    expect(() => readTotpText('otpauth://hotp/X?secret=JBSWY3DPEHPK3PXP&counter=1')).toThrow(expect.objectContaining({ code: 'qr_not_totp' }));
    expect(() => readTotpText('otpauth-migration://offline?data=abc')).toThrow(expect.objectContaining({ code: 'qr_google_migration' }));
  });
});

describe('normalizeKey', () => {
  it('accepts a typed key with spaces or a link, and refuses anything else', () => {
    expect(normalizeKey(' jbsw y3dp ehpk 3pxp ')).toEqual({ uri: 'JBSWY3DPEHPK3PXP', issuer: '', account: '' });
    expect(normalizeKey('otpauth://totp/Mail:me?secret=JBSWY3DPEHPK3PXP').issuer).toBe('Mail');
    expect(() => normalizeKey('not a key')).toThrow(expect.objectContaining({ code: 'invalid_totp' }));
    expect(() => normalizeKey('')).toThrow(expect.objectContaining({ code: 'invalid_totp' }));
  });
});

describe('cropBox', () => {
  it('turns a box picked on the page into pixels of the screenshot, which may be at a higher density', () => {
    expect(cropBox({ x: 10, y: 20, width: 100, height: 50 }, 1000, 2000, 1200)).toEqual({ x: 20, y: 40, width: 200, height: 100 });
  });
  it('stays inside the screenshot', () => {
    expect(cropBox({ x: -5, y: 590, width: 100, height: 100 }, 800, 800, 600)).toEqual({ x: 0, y: 590, width: 95, height: 10 });
    expect(cropBox({ x: 900, y: 0, width: 50, height: 50 }, 800, 800, 600)).toBeNull();
  });
});
