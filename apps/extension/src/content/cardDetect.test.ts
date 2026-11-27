import { beforeEach, describe, expect, it } from 'vitest';
import { type CardValues, cardCandidates, detectCardForms, pickOption } from './cardDetect';

const html = (s: string) => (document.body.innerHTML = s);
const fieldsOf = () => detectCardForms(document, { layout: false }).map((f) => Object.fromEntries([...f.fields].map(([el, kind]) => [el.id, kind])));
const card: CardValues = { cardholder: 'NGUYEN VAN AN', number: '4111111111111111', expMonth: '03', expYear: '2031', cvv: '737' };
const el = (id: string) => document.getElementById(id) as HTMLInputElement;

beforeEach(() => html(''));

describe('detectCardForms', () => {
  it('reads the cc-* autocomplete tokens, also after a section prefix', () => {
    html(`<form>
      <input id="n" autocomplete="cc-name"><input id="c" autocomplete="section-pay cc-number" type="tel">
      <input id="e" autocomplete="cc-exp"><input id="m" autocomplete="cc-exp-month"><select id="y" autocomplete="cc-exp-year"><option>2031</option></select>
      <input id="s" autocomplete="cc-csc" type="password"><input id="mail" autocomplete="email"></form>`);
    expect(fieldsOf()).toEqual([{ n: 'name', c: 'number', e: 'exp', m: 'expMonth', y: 'expYear', s: 'csc' }]);
  });

  it('recognises unmistakable names and labels, in English and Vietnamese', () => {
    html(`<form>
      <label for="a">Số thẻ</label><input id="a">
      <label for="b">Tên in trên thẻ</label><input id="b">
      <input id="cardExpiry" placeholder="MM / YY"><input id="x" name="cvv">
      <input id="note" name="order_note"></form>`);
    expect(fieldsOf()).toEqual([{ a: 'number', b: 'name', cardExpiry: 'exp', x: 'csc' }]);
    html(`<form><input id="p" name="card_number"><input id="q" name="exp_month"><input id="r" name="exp_year"><input id="s" name="cvc"></form>`);
    expect(fieldsOf()).toEqual([{ p: 'number', q: 'expMonth', r: 'expYear', s: 'csc' }]);
  });

  it('leaves ordinary forms alone: addresses, logins, one-time codes, a lone security code', () => {
    html(`<form><input id="n" autocomplete="name"><input id="t" autocomplete="tel"><input id="z" name="postal_code"></form>
      <form><input id="u" name="username"><input id="p" type="password"></form>
      <form><label for="o">Security code</label><input id="o" autocomplete="one-time-code"></form>
      <form><input id="v" name="cvv"></form>`);
    expect(fieldsOf()).toEqual([]);
  });

  it('skips hidden, disabled and read-only fields', () => {
    html(`<form><input id="a" autocomplete="cc-number" type="hidden"><input id="b" autocomplete="cc-number" disabled><input id="c" autocomplete="cc-number" readonly><input id="d" autocomplete="cc-number" style="display:none"></form>`);
    expect(fieldsOf()).toEqual([]);
  });
});

describe('cardCandidates', () => {
  it('number, name and code as stored', () => {
    html('<input id="a">');
    expect(cardCandidates('number', card, el('a'))).toEqual(['4111111111111111']);
    expect(cardCandidates('name', card, el('a'))).toEqual(['NGUYEN VAN AN']);
    expect(cardCandidates('csc', card, el('a'))).toEqual(['737']);
  });

  it('expiry: MM/YY by default, MM/YYYY when the field asks, digits only for a 4-character field, ISO for type=month', () => {
    html('<input id="a"><input id="b" placeholder="MM/YYYY"><input id="c" maxlength="4"><input id="d" type="month"><input id="e" maxlength="7"><input id="f" placeholder="MM / YY">');
    expect(cardCandidates('exp', card, el('a'))[0]).toBe('03/31');
    expect(cardCandidates('exp', card, el('b'))[0]).toBe('03/2031');
    expect(cardCandidates('exp', card, el('c'))[0]).toBe('0331');
    expect(cardCandidates('exp', card, el('d'))).toEqual(['2031-03']);
    expect(cardCandidates('exp', card, el('e'))[0]).toBe('03/2031');
    expect(cardCandidates('exp', card, el('f'))[0]).toBe('03 / 31');
  });

  it('year: four digits unless the field holds two', () => {
    html('<input id="a"><input id="b" maxlength="2"><input id="c" placeholder="YY">');
    expect(cardCandidates('expYear', card, el('a'))[0]).toBe('2031');
    expect(cardCandidates('expYear', card, el('b'))[0]).toBe('31');
    expect(cardCandidates('expYear', card, el('c'))[0]).toBe('31');
    expect(cardCandidates('expMonth', card, el('a'))).toEqual(['03', '3']);
  });

  it('a card without an expiry fills nothing into expiry fields', () => {
    html('<input id="a">');
    const none = { ...card, expMonth: '', expYear: '' };
    expect(cardCandidates('exp', none, el('a'))).toEqual([]);
    expect(cardCandidates('expMonth', none, el('a'))).toEqual([]);
    expect(cardCandidates('expYear', none, el('a'))).toEqual([]);
  });
});

describe('pickOption', () => {
  const select = (opts: string) => {
    html(`<select id="s">${opts}</select>`);
    return document.getElementById('s') as HTMLSelectElement;
  };
  it('matches by value, by text, or by a text that starts with the number', () => {
    expect(pickOption(select('<option value="">Month</option><option value="3">March</option>'), ['03', '3'])).toBe('3');
    expect(pickOption(select('<option value="m3">03 - March</option><option value="m12">12 - December</option>'), ['03', '3'])).toBe('m3');
    expect(pickOption(select('<option value="a">31</option><option value="b">32</option>'), ['2031', '31'])).toBe('a');
    expect(pickOption(select('<option>2030</option>'), ['2031', '31'])).toBeNull();
  });
  it('does not take 3 for 30 or 31', () => {
    expect(pickOption(select('<option value="30">30</option><option value="31">31</option>'), ['03', '3'])).toBeNull();
  });
});
