import { beforeEach, describe, expect, it } from 'vitest';
import { detectProfileForms, profileValues, splitFullName } from './profileDetect';

const html = (s: string) => (document.body.innerHTML = s);
const fieldsOf = () => detectProfileForms(document, { layout: false }).map((f) => Object.fromEntries([...f.fields].map(([el, kind]) => [el.id, kind])));

beforeEach(() => html(''));

describe('detectProfileForms', () => {
  it('detects an address form by autocomplete', () => {
    html(`<form>
      <input id="n" autocomplete="name"><input id="e" autocomplete="email"><input id="t" autocomplete="tel">
      <input id="a1" autocomplete="address-line1"><input id="a2" autocomplete="address-line2">
      <input id="c" autocomplete="address-level2"><input id="s" autocomplete="address-level1">
      <input id="z" autocomplete="postal-code"><select id="co" autocomplete="country"><option>Việt Nam</option></select>
      <input id="o" autocomplete="organization"></form>`);
    expect(fieldsOf()).toEqual([{ n: 'fullName', e: 'email', t: 'phone', a1: 'address1', a2: 'address2', c: 'city', s: 'state', z: 'postalCode', co: 'country', o: 'company' }]);
  });

  it('detects vietnamese labels and names', () => {
    html(`<form>
      <label for="hoten">Họ và tên</label><input id="hoten">
      <label for="sdt">Số điện thoại</label><input id="sdt">
      <label for="dc">Địa chỉ</label><input id="dc">
      <label for="tinh">Tỉnh/Thành phố</label><input id="tinh">
      <label for="quan">Quận/Huyện</label><input id="quan">
      <input id="mail" name="email" type="email"></form>`);
    expect(fieldsOf()).toEqual([{ hoten: 'fullName', sdt: 'phone', dc: 'address1', tinh: 'state', quan: 'city', mail: 'email' }]);
  });

  it('given and family name fields', () => {
    html(`<form><input id="f" autocomplete="given-name"><input id="l" name="last_name"><input id="e" type="email"></form>`);
    expect(fieldsOf()).toEqual([{ f: 'givenName', l: 'familyName', e: 'email' }]);
  });

  it('ignores login forms and forms with a single recognised field', () => {
    html(`<form><input id="u" type="email"><input id="p" type="password"></form><form><input id="only" autocomplete="email"></form>`);
    expect(fieldsOf()).toEqual([]);
  });

  it('splits full names the Vietnamese way', () => {
    expect(splitFullName('Nguyễn Văn An')).toEqual({ given: 'An', family: 'Nguyễn Văn' });
    expect(splitFullName('  Cher ')).toEqual({ given: 'Cher', family: '' });
  });

  it('maps a profile to field values', () => {
    const p = { kind: 'profile' as const, name: 'x', categoryId: null, fullName: 'Nguyễn Văn An', email: 'a@x', phone: '09', company: '', address1: '1 Lê Lợi', address2: '', city: 'Quận 1', state: 'HCM', postalCode: '700000', country: 'Việt Nam' };
    const v = profileValues(p);
    expect(v.givenName).toBe('An');
    expect(v.familyName).toBe('Nguyễn Văn');
    expect(v.fullName).toBe('Nguyễn Văn An');
    expect(v.streetAddress).toBe('1 Lê Lợi');
  });
});
