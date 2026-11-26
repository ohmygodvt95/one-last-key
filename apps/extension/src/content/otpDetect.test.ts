import { beforeEach, describe, expect, it } from 'vitest';
import { detectOtpFields } from './otpDetect';

const html = (s: string) => (document.body.innerHTML = s);
const ids = () => detectOtpFields(document, { layout: false }).map((e) => e.id);
beforeEach(() => html(''));

describe('detectOtpFields', () => {
  it('finds one-time-code autocomplete fields', () => {
    html(`<form><input id="c" autocomplete="one-time-code" inputmode="numeric"></form>`);
    expect(ids()).toEqual(['c']);
  });
  it('finds fields named like a 2FA code, including Vietnamese labels', () => {
    html(`<input id="a" name="totp"><label for="b">Mã xác thực</label><input id="b" maxlength="6"><input id="c" name="mfa_code" maxlength="8">`);
    expect(ids()).toEqual(['a', 'b', 'c']);
  });
  it('ignores password, search and long free-text fields', () => {
    html(`<input id="p" type="password" name="otp"><input id="s" type="search" name="code"><input id="promo" name="promo_code" maxlength="20"><input id="zip" name="postal_code">`);
    expect(ids()).toEqual([]);
  });
});
