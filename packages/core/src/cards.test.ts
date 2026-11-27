import { describe, expect, it } from 'vitest';
import { cardBrand, cardExpired, expiryText, formatCardNumber, luhnValid, maskCard, normalizeCardNumber, parseExpiry } from './cards';

describe('card numbers', () => {
  it('normalizes, formats and masks', () => {
    expect(normalizeCardNumber('4111-1111 1111 1111')).toBe('4111111111111111');
    expect(formatCardNumber('4111111111111111')).toBe('4111 1111 1111 1111');
    expect(formatCardNumber('378282246310005')).toBe('3782 822463 10005');
    expect(maskCard('4111 1111 1111 1111')).toBe('•••• 1111');
    expect(maskCard('')).toBe('');
  });
  it('recognizes the brand from the prefix', () => {
    expect(cardBrand('4111111111111111')).toBe('visa');
    expect(cardBrand('5555555555554444')).toBe('mastercard');
    expect(cardBrand('2223003122003222')).toBe('mastercard');
    expect(cardBrand('378282246310005')).toBe('amex');
    expect(cardBrand('9704000000000018')).toBe('napas');
    expect(cardBrand('3530111333300000')).toBe('jcb');
    expect(cardBrand('6011111111111117')).toBe('discover');
    expect(cardBrand('1234')).toBeNull();
  });
  it('checks the Luhn digit', () => {
    expect(luhnValid('4111 1111 1111 1111')).toBe(true);
    expect(luhnValid('4111 1111 1111 1112')).toBe(false);
    expect(luhnValid('42')).toBe(false);
  });
});

describe('expiry', () => {
  it('parses the usual spellings', () => {
    expect(parseExpiry('3/27')).toEqual({ expMonth: '03', expYear: '2027' });
    expect(parseExpiry('03 / 2027')).toEqual({ expMonth: '03', expYear: '2027' });
    expect(parseExpiry('0327')).toEqual({ expMonth: '03', expYear: '2027' });
    expect(parseExpiry('2027-03')).toEqual({ expMonth: '03', expYear: '2027' });
    expect(parseExpiry('')).toEqual({ expMonth: '', expYear: '' });
    expect(parseExpiry('13/27')).toBeNull();
    expect(parseExpiry('soon')).toBeNull();
  });
  it('prints and compares', () => {
    expect(expiryText({ expMonth: '03', expYear: '2027' })).toBe('03/27');
    expect(expiryText({ expMonth: '03', expYear: '2027' }, true)).toBe('03/2027');
    expect(expiryText({ expMonth: '', expYear: '' })).toBe('');
    const now = new Date('2026-11-28T00:00:00Z');
    expect(cardExpired({ expMonth: '10', expYear: '2026' }, now)).toBe(true);
    expect(cardExpired({ expMonth: '11', expYear: '2026' }, now)).toBe(false);
    expect(cardExpired({ expMonth: '', expYear: '' }, now)).toBe(false);
  });
});
