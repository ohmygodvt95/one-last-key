// Finds fields that expect a one-time 2FA code.

const OTP_HINT = /\b(otp|totp|2fa|mfa|one.?time|verification.?code|auth(entication)?.?code|security.?code)\b|mã.?(xác|otp|bảo|2fa)|ma.?xac/i;
const NOT_OTP = /promo|coupon|postal|zip|captcha|voucher|gift|discount|invite/i;

function hint(el: HTMLInputElement) {
  const label = el.labels?.[0]?.textContent ?? '';
  return [el.name, el.id, el.placeholder, el.getAttribute('aria-label') ?? '', label].join(' ').replace(/[_-]/g, ' ');
}

export function detectOtpFields(root: Document | ShadowRoot = document, opts: { layout?: boolean } = {}): HTMLInputElement[] {
  const layout = opts.layout ?? true;
  return [...root.querySelectorAll('input')].filter((el) => {
    if (!['text', 'tel', 'number', ''].includes(el.type) || el.disabled || el.readOnly) return false;
    const st = el.ownerDocument.defaultView?.getComputedStyle(el);
    if (st && (st.display === 'none' || st.visibility === 'hidden')) return false;
    if (layout) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
    }
    if ((el.getAttribute('autocomplete') ?? '').toLowerCase().includes('one-time-code')) return true;
    const h = hint(el);
    if (NOT_OTP.test(h)) return false;
    const max = el.maxLength;
    return OTP_HINT.test(h) && (max <= 0 || (max >= 4 && max <= 10));
  });
}
