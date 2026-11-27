import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ApiClient } from './api';
import { generateKey } from './crypto';
import './exporter'; // registers this app's own JSON format, as the apps do
import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, ImportFormatError, detectAndParse } from './importers';
import { prepareImport, runImport } from './importPlan';
import { VaultStore } from './sync';
import { FakeServer } from './testing/fakeServer';
import { parseTotp } from './totp';

/** Fixture files hold invented data only; the e2e suite uploads the same files. */
const fixture = (name: string) => readFileSync(new URL(`../../../e2e/fixtures/${name}`, import.meta.url), 'utf8');
const code = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e instanceof ImportFormatError ? e.code : e;
  }
  return 'no error';
};
const TOTP = 'otpauth://totp/SaoMai:an?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=SaoMai';
const TRICKY = 'Mot,Mat-Khau "Dai" 11';

describe('Bitwarden JSON', () => {
  const r = detectAndParse(fixture('bitwarden.json'));

  it('logins with every address and match type, 2FA key, history, folder, favourite', () => {
    expect(r.source).toBe('bitwarden');
    expect(r.logins).toHaveLength(2);
    expect(r.logins[0]).toEqual({
      name: 'Ngân hàng Sao Mai',
      url: 'https://ib.saomai.example/login',
      urls: [{ url: 'https://ib.saomai.example/login', match: 'domain' }, { url: 'https://app.saomai.example', match: 'host' }],
      username: 'an.nguyen',
      password: 'Kho-Bau-Rat-Dai-4471',
      notes: 'Hỏi tổng đài 1900 0000',
      favorite: true,
      categoryName: 'Tài chính',
      totp: TOTP,
      history: [{ password: 'mat-khau-cu-1', changedAt: '2026-03-01T08:00:00.000Z' }],
      fields: [{ label: 'Mã khách hàng', value: 'KH-7781', type: 'text' }, { label: 'PIN', value: '904512', type: 'hidden' }, { label: 'Nhận sao kê', value: 'true', type: 'text' }],
    });
    expect(() => parseTotp(r.logins[0]!.totp!)).not.toThrow();
  });
  it('an archived item stays archived; a login without addresses is kept', () => {
    expect(r.logins[1]).toMatchObject({ name: 'Diễn đàn', url: '', urls: [], archived: true, categoryName: null });
  });
  it('secure notes, cards and identities become notes, cards and profiles; nested folders are flattened', () => {
    expect(r.notes).toEqual([{ name: 'Wifi văn phòng', notes: 'SSID: VanPhong\nmật khẩu: cà-phê-sữa-đá', favorite: false, categoryName: 'Công việc / Dự án' }]);
    expect(r.cards).toEqual([{ name: 'Thẻ Visa Sao Mai', cardholder: 'NGUYEN VAN AN', number: '4111111111111111', expMonth: '03', expYear: '2031', cvv: '737', notes: 'Thẻ phụ', favorite: false, categoryName: 'Tài chính' }]);
    expect(r.profiles).toHaveLength(1);
    expect(r.profiles![0]).toMatchObject({ name: 'Nhà riêng', fullName: 'An Văn Nguyễn', email: 'an@saomai.example', phone: '0900 000 001', company: 'Công ty Sao Mai', address1: '12 Đường Hoa Sữa', address2: '', city: 'Đà Nẵng', postalCode: '550000', country: 'VN' });
    expect(r.categories).toEqual(['Tài chính', 'Công việc / Dự án']);
  });
  it('item types it has no place for are reported as skipped, not dropped silently', () => {
    expect(r.skipped).toEqual([{ row: 6, reason: 'unsupported' }]);
  });
  it('an encrypted or password-protected export is refused with its own message', () => {
    expect(code(() => detectAndParse(JSON.stringify({ encrypted: true, encKeyValidation_DO_NOT_EDIT: '2.x', folders: [], items: [] })))).toBe('encrypted_other');
    expect(code(() => detectAndParse(JSON.stringify({ encrypted: true, passwordProtected: true, salt: 'x', kdfIterations: 600000, data: '2.x' })))).toBe('encrypted_other');
  });
  it('lands in the vault encrypted like any other item, with cards, fields and archive intact', async () => {
    const store = new VaultStore(new ApiClient('http://api.test', async () => 'tok', new FakeServer().fetch), 'u1', generateKey());
    const res = await runImport(store, await prepareImport(store, r));
    expect(res).toMatchObject({ imported: 5, failed: [] });
    const kinds = store.items().map((i) => i.data.kind).sort();
    expect(kinds).toEqual(['card', 'category', 'category', 'login', 'login', 'note', 'profile']);
    const bank = store.items().find((i) => (i.data as { name: string }).name === 'Ngân hàng Sao Mai')!.data;
    expect(bank).toMatchObject({ totp: TOTP, fields: [{ label: 'Mã khách hàng' }, { label: 'PIN', type: 'hidden' }, { label: 'Nhận sao kê' }] });
    expect(store.items().find((i) => (i.data as { name: string }).name === 'Diễn đàn')!.data).toMatchObject({ archived: true });
    expect((await prepareImport(store, r)).duplicates).toBe(5); // importing twice adds nothing
  });
});

describe('Bitwarden CSV', () => {
  const r = detectAndParse(fixture('bitwarden.csv'));
  it('logins, notes, folder, favourite, 2FA key, several addresses, fields as text', () => {
    expect(r.source).toBe('bitwarden-csv');
    expect(r.logins).toHaveLength(2);
    expect(r.logins[0]).toMatchObject({
      name: 'Ngân hàng Sao Mai', username: 'an.nguyen', password: 'Kho-Bau-Rat-Dai-4471', favorite: true, categoryName: 'Tài chính', totp: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
      urls: [{ url: 'https://ib.saomai.example/login', match: 'domain' }, { url: 'https://app.saomai.example', match: 'domain' }],
      fields: [{ label: 'Mã khách hàng', value: 'KH-7781', type: 'text' }, { label: 'PIN', value: '904512', type: 'text' }],
    });
    expect(r.logins[1]).toMatchObject({ name: 'Diễn đàn', password: TRICKY, favorite: false, categoryName: null });
    expect(r.notes).toEqual([{ name: 'Wifi văn phòng', notes: 'SSID: VanPhong\nmật khẩu: cà-phê-sữa-đá', favorite: false, categoryName: 'Công việc / Dự án' }]);
    expect(r.skipped).toEqual([{ row: 5, reason: 'empty' }]);
  });
});

describe('1Password CSV', () => {
  const r = detectAndParse(fixture('1password.csv'));
  it('logins with 2FA, favourite, tags and archive; a row without credentials is a note', () => {
    expect(r.source).toBe('1password');
    expect(r.logins).toEqual([
      { name: 'Ngân hàng Sao Mai', url: 'https://ib.saomai.example/login', username: 'an.nguyen', password: 'Kho-Bau-Rat-Dai-4471', notes: 'Hỏi tổng đài 1900 0000', favorite: true, categoryName: null, totp: TOTP, tags: ['Tài chính', 'Gia đình'] },
      { name: 'Diễn đàn', url: 'https://forum.example', username: 'an', password: TRICKY, notes: '', favorite: false, categoryName: null, archived: true },
    ]);
    expect(r.notes).toEqual([{ name: 'Wifi văn phòng', notes: 'SSID: VanPhong\nmật khẩu: cà-phê-sữa-đá', favorite: false, categoryName: null, tags: ['Công việc'] }]);
  });
  it('older exports with a Website column are recognized too', () => {
    const old = detectAndParse('Title,Website,Username,Password,Notes\nShop,https://shop.example,an,pw-1,\n');
    expect(old).toMatchObject({ source: '1password', logins: [{ name: 'Shop', url: 'https://shop.example', username: 'an', password: 'pw-1' }] });
  });
});

describe('KeePass CSV', () => {
  it('KeePass 2.x columns', () => {
    const r = detectAndParse(fixture('keepass.csv'));
    expect(r.source).toBe('keepass');
    expect(r.logins).toEqual([
      { name: 'Ngân hàng Sao Mai', url: 'https://ib.saomai.example/login', username: 'an.nguyen', password: 'Kho-Bau-Rat-Dai-4471', notes: 'Hỏi tổng đài 1900 0000', favorite: false, categoryName: null },
      { name: 'Diễn đàn', url: 'https://forum.example', username: 'an', password: TRICKY, notes: '', favorite: false, categoryName: null },
    ]);
    expect(r.notes).toEqual([{ name: 'Ghi chú không có mật khẩu', notes: 'chỉ có ghi chú', favorite: false, categoryName: null }]);
  });
  it('KeePassXC columns: groups become categories without the root group, TOTP is kept', () => {
    const r = detectAndParse(fixture('keepassxc.csv'));
    expect(r.source).toBe('keepass');
    expect(r.logins.map((l) => [l.name, l.categoryName, l.totp ? 'totp' : ''])).toEqual([['Ngân hàng Sao Mai', 'Tài chính', 'totp'], ['Diễn đàn', null, ''], ['Máy chủ thử nghiệm', 'Công việc / Dự án', '']]);
    expect(r.logins[2]).toMatchObject({ url: '', username: 'root', notes: 'dòng 1\ndòng 2' });
    expect(() => parseTotp(r.logins[0]!.totp!)).not.toThrow();
    expect(r.categories).toEqual(['Tài chính', 'Công việc / Dự án']);
  });
});

describe('Firefox CSV', () => {
  const r = detectAndParse(fixture('firefox.csv'));
  it('names logins after the host, keeps when the password changed, skips Firefox’s own account row', () => {
    expect(r.source).toBe('firefox');
    expect(r.logins).toEqual([
      { name: 'ib.saomai.example', url: 'https://ib.saomai.example', username: 'an.nguyen', password: 'Kho-Bau-Rat-Dai-4471', notes: '', favorite: false, categoryName: null, passwordUpdatedAt: '2025-06-01T08:00:00.000Z' },
      { name: 'forum.example', url: 'https://forum.example', username: 'an', password: TRICKY, notes: '', favorite: false, categoryName: null, passwordUpdatedAt: '2025-02-01T08:00:00.000Z' },
    ]);
    expect(r.skipped).toEqual([{ row: 4, reason: 'unsupported' }]);
  });
});

describe('untrusted input', () => {
  it('refuses files over the size limit before parsing them', () => {
    expect(code(() => detectAndParse(`name,url,username,password\n${'x'.repeat(IMPORT_MAX_BYTES)}`))).toBe('too_large');
  });
  it('refuses files with too many rows or items', () => {
    expect(code(() => detectAndParse(`name,url,username,password\n${'a,https://a.example,u,p\n'.repeat(IMPORT_MAX_ROWS + 1)}`))).toBe('too_many_rows');
    expect(code(() => detectAndParse(JSON.stringify({ encrypted: false, items: Array.from({ length: IMPORT_MAX_ROWS + 1 }, () => ({ type: 2, name: 'n' })) })))).toBe('too_many_rows');
  });
  it('malformed or unrecognized files give a clear error, never a crash', () => {
    expect(code(() => detectAndParse('{"encrypted": false, "items": [}'))).toBe('invalid_json');
    expect(code(() => detectAndParse('{"hello": "world"}'))).toBe('unknown_format');
    expect(code(() => detectAndParse('{"items": "not a list"}'))).toBe('unknown_format');
    expect(code(() => detectAndParse('just some text'))).toBe('unknown_format');
    expect(code(() => detectAndParse('colour,size\nred,1\n'))).toBe('unknown_format');
    expect(code(() => detectAndParse('name,url\nA,https://a.example\n'))).toBe('missing_columns');
  });
  it('odd values inside a recognized file are read as text or dropped', () => {
    const r = detectAndParse(JSON.stringify({ encrypted: false, folders: 'x', items: [null, 7, { type: 1, name: { toString: 'x' }, login: { uris: [{ uri: 5 }, 'x'], username: ['a'], password: 9, totp: {} }, fields: [{ name: '<img src=x onerror=alert(1)>', value: '=cmd|calc', type: 0 }] }, { type: 3, card: null }] }));
    expect(r.logins).toEqual([{ name: '0.0.0.5', url: '5', urls: [{ url: '5', match: 'domain' }], username: '', password: '9', notes: '', favorite: false, categoryName: null, fields: [{ label: '<img src=x onerror=alert(1)>', value: '=cmd|calc', type: 'text' }] }]);
    expect(r.skipped).toEqual([{ row: 1, reason: 'unsupported' }, { row: 2, reason: 'unsupported' }, { row: 4, reason: 'unsupported' }]);
  });
  it('a CSV whose rows are shorter or longer than the header does not throw', () => {
    const r = detectAndParse('Title,Url,Username,Password\nShort\nLong,https://l.example,u,p,extra,more\n');
    expect(r.logins).toEqual([{ name: 'Long', url: 'https://l.example', username: 'u', password: 'p', notes: '', favorite: false, categoryName: null }]);
    expect(r.skipped).toEqual([{ row: 2, reason: 'empty' }]);
  });
});
