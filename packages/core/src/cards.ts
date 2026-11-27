import type { CardData } from './items';

/** Digits only (spaces and dashes are how people type and paste card numbers). */
export const normalizeCardNumber = (s: string): string => (typeof s === 'string' ? s : '').replace(/\D/g, '').slice(0, 19);

/** "4111 1111 1111 1111"; American Express groups as 4-6-5. */
export function formatCardNumber(number: string): string {
  const n = normalizeCardNumber(number);
  if (/^3[47]/.test(n)) return [n.slice(0, 4), n.slice(4, 10), n.slice(10)].filter(Boolean).join(' ');
  return n.replace(/(.{4})(?=.)/g, '$1 ');
}

/** "•••• 1111", or "" without a number. */
export function maskCard(number: string): string {
  const n = normalizeCardNumber(number);
  return n ? `•••• ${n.slice(-4)}` : '';
}

export type CardBrand = 'visa' | 'mastercard' | 'amex' | 'discover' | 'jcb' | 'diners' | 'unionpay' | 'napas';
export const CARD_BRAND_NAMES: Record<CardBrand, string> = { visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express', discover: 'Discover', jcb: 'JCB', diners: 'Diners Club', unionpay: 'UnionPay', napas: 'NAPAS' };

/** The network a number belongs to, from its first digits; null when unknown. */
export function cardBrand(number: string): CardBrand | null {
  const n = normalizeCardNumber(number);
  const p2 = Number(n.slice(0, 2));
  const p4 = Number(n.slice(0, 4));
  if (/^4/.test(n)) return 'visa';
  if ((p2 >= 51 && p2 <= 55) || (p4 >= 2221 && p4 <= 2720)) return 'mastercard';
  if (/^3[47]/.test(n)) return 'amex';
  if (/^9704/.test(n)) return 'napas';
  if (/^35/.test(n)) return 'jcb';
  if (/^(36|38|30[0-5])/.test(n)) return 'diners';
  if (/^(6011|65|64[4-9])/.test(n)) return 'discover';
  if (/^62/.test(n)) return 'unionpay';
  return null;
}

/** Luhn checksum: catches typos, says nothing about whether the card exists. */
export function luhnValid(number: string): boolean {
  const n = normalizeCardNumber(number);
  if (n.length < 12) return false;
  let sum = 0;
  for (let i = 0; i < n.length; i++) {
    let d = Number(n[n.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/** Reads what people type for an expiry ("3/27", "03 / 2027", "0327", "2027-03") into month "03" and year "2027". */
export function parseExpiry(text: string): { expMonth: string; expYear: string } | null {
  const s = text.trim();
  if (!s) return { expMonth: '', expYear: '' };
  let m: string | undefined;
  let y: string | undefined;
  const iso = /^(\d{4})\s*[-/.]\s*(\d{1,2})$/.exec(s);
  const my = /^(\d{1,2})\s*[-/.\s]\s*(\d{2}|\d{4})$/.exec(s);
  const packed = /^(\d{2})(\d{2}|\d{4})$/.exec(s);
  if (iso) [, y, m] = iso;
  else if (my) [, m, y] = my;
  else if (packed) [, m, y] = packed;
  if (!m || !y) return null;
  const month = Number(m);
  if (month < 1 || month > 12) return null;
  return { expMonth: String(month).padStart(2, '0'), expYear: y.length === 2 ? `20${y}` : y };
}

/** "03/27", or "" when the card has no expiry. */
export function expiryText(c: Pick<CardData, 'expMonth' | 'expYear'>, fullYear = false): string {
  if (!c.expMonth && !c.expYear) return '';
  return `${c.expMonth || '--'}/${fullYear ? c.expYear || '----' : c.expYear.slice(-2) || '--'}`;
}

export function cardExpired(c: Pick<CardData, 'expMonth' | 'expYear'>, now = new Date()): boolean {
  const y = Number(c.expYear);
  const m = Number(c.expMonth);
  if (!y || !m) return false;
  return y < now.getFullYear() || (y === now.getFullYear() && m < now.getMonth() + 1);
}
