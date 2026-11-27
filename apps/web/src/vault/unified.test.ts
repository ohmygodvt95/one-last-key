import type { CardData, CategoryData, LoginData, NoteData, ProfileData, VaultItem } from '@my-password/core';
import { emptyCard, emptyProfile } from '@my-password/core';
import { describe, expect, it } from 'vitest';
import { dicts } from '../i18n';
import { groupByLetter, letterOf, listEntries, vaultCounts } from './unified';

let rev = 0;
const item = (id: string, data: VaultItem['data'], deletedAt: string | null = null): VaultItem => ({ id, revision: ++rev, deletedAt, data });
const login = (id: string, over: Partial<LoginData> = {}, deletedAt: string | null = null) =>
  item(id, { kind: 'login', name: id, urls: [], username: '', password: '', notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null, ...over }, deletedAt);
const note = (id: string, over: Partial<NoteData> = {}, deletedAt: string | null = null) =>
  item(id, { kind: 'note', name: id, notes: '', categoryId: null, favorite: false, ...over }, deletedAt);
const profile = (id: string, over: Partial<ProfileData> = {}, deletedAt: string | null = null) => item(id, { ...emptyProfile(), name: id, ...over }, deletedAt);
const card = (id: string, over: Partial<CardData> = {}) => item(id, { ...emptyCard(), name: id, ...over });
const cat = (id: string, name: string) => item(id, { kind: 'category', name } satisfies CategoryData);

const items: VaultItem[] = [
  login('l-bank', { name: 'Ngân hàng', urls: [{ url: 'https://ib.vietcombank.com.vn', match: 'domain' }], categoryId: 'c1', notes: 'Mã PIN thẻ: hỏi mẹ\nSố tổng đài 1900 54 54 13' }),
  login('l-git', { name: 'GitHub', username: 'octo', password: 'hunter2-secret', totp: 'JBSWY3DPEHPK3PXP', urls: [{ url: 'https://github.com/login', match: 'domain' }], favorite: true }),
  note('n-wifi', { name: 'Wifi nhà', notes: 'SSID: NhaMinh\nmật khẩu: rất-khó-đoán', favorite: true, categoryId: 'c1' }),
  note('n-codes', { name: 'Mã khôi phục GitHub', notes: '1111-2222' }),
  profile('p-home', { name: 'Nhà riêng', fullName: 'Nguyễn Văn An', email: 'an@example.vn', city: 'Đà Nẵng', categoryId: 'gone' }),
  login('l-old', { name: 'Old' }, '2026-01-01T00:00:00Z'),
  note('n-old', { name: 'Ghi chú cũ' }, '2026-01-01T00:00:00Z'),
  cat('c1', 'Tài chính'),
  item('s', { kind: 'settings', neverSave: [], generator: {} as never, autoLockMinutes: 15 }),
  item('u', { kind: 'passkey', name: 'From the future' }),
];
const ids = (r: { item: VaultItem }[]) => r.map((e) => e.item.id);

describe('listEntries', () => {
  it('"all" lists every kind, without trash, categories, settings or unknown kinds, sorted by name', () => {
    expect(ids(listEntries(items, { type: 'all' }))).toEqual(['l-git', 'n-codes', 'l-bank', 'p-home', 'n-wifi']);
  });

  it('favourites, kind, category, uncategorized, site and trash filters', () => {
    expect(ids(listEntries(items, { type: 'favorites' }))).toEqual(['l-git', 'n-wifi']);
    expect(ids(listEntries(items, { type: 'logins' }))).toEqual(['l-git', 'l-bank']);
    expect(ids(listEntries(items, { type: 'notes' }))).toEqual(['n-codes', 'n-wifi']);
    expect(ids(listEntries(items, { type: 'profiles' }))).toEqual(['p-home']);
    expect(ids(listEntries(items, { type: 'category', id: 'c1' }))).toEqual(['l-bank', 'n-wifi']);
    // p-home points at a category that no longer exists
    expect(ids(listEntries(items, { type: 'category', id: null }))).toEqual(['l-git', 'n-codes', 'p-home']);
    expect(ids(listEntries(items, { type: 'site', domain: 'github.com' }))).toEqual(['l-git']);
    expect(ids(listEntries(items, { type: 'trash' }))).toEqual(['n-old', 'l-old']);
  });

  it('rows carry the kind and a second line', () => {
    const rows = Object.fromEntries(listEntries(items, { type: 'all' }).map((e) => [e.item.id, e]));
    expect(rows['l-git']).toMatchObject({ kind: 'login', title: 'GitHub', subtitle: 'octo' });
    expect(rows['l-bank']).toMatchObject({ subtitle: 'vietcombank.com.vn' });
    expect(rows['n-wifi']).toMatchObject({ kind: 'note', subtitle: 'SSID: NhaMinh' });
    expect(rows['p-home']).toMatchObject({ kind: 'profile', subtitle: 'Nguyễn Văn An · an@example.vn' });
  });

  it('search covers every kind, ignores accents, and puts name matches first', () => {
    // "github": a login by name, a note by name; name-prefix before name-contains
    expect(ids(listEntries(items, { type: 'all' }, 'GITHUB'))).toEqual(['l-git', 'n-codes']);
    expect(ids(listEntries(items, { type: 'all' }, 'nguyen van'))).toEqual(['p-home']);
    expect(ids(listEntries(items, { type: 'notes' }, 'github'))).toEqual(['n-codes']);
  });

  it('search reaches notes of logins, note bodies and profile fields, and says where it matched', () => {
    const [bank] = listEntries(items, { type: 'all' }, 'tong dai');
    expect(bank!.item.id).toBe('l-bank');
    expect(bank!.match!.label(dicts.vi)).toBe('Ghi chú');
    expect(bank!.match!.text).toContain('Số tổng đài 1900');

    const [wifi] = listEntries(items, { type: 'all' }, 'rat-kho');
    expect(wifi!.item.id).toBe('n-wifi');
    expect(wifi!.match!.label(dicts.vi)).toBe('Nội dung');

    const [home] = listEntries(items, { type: 'all' }, 'da nang');
    expect(home!.item.id).toBe('p-home');
    expect(home!.match!.label(dicts.vi)).toBe(dicts.vi.profileFields.city);

    // a hit in the visible lines needs no extra excerpt
    expect(listEntries(items, { type: 'all' }, 'octo')[0]!.match).toBeNull();
  });

  it('never searches passwords or 2FA keys', () => {
    expect(listEntries(items, { type: 'all' }, 'hunter2')).toEqual([]);
    expect(listEntries(items, { type: 'all' }, 'JBSWY3')).toEqual([]);
  });

  it('sorts by most recently changed (highest revision first)', () => {
    expect(ids(listEntries(items, { type: 'all' }, '', 'recent'))).toEqual(['p-home', 'n-codes', 'n-wifi', 'l-git', 'l-bank']);
  });
});

describe('phase 3: cards, tags, custom fields, archive', () => {
  const more: VaultItem[] = [
    ...items,
    card('k-visa', { name: 'Thẻ Visa', cardholder: 'NGUYEN VAN AN', number: '4111111111111111', cvv: '737', tags: ['Tài chính'] }),
    login('l-tagged', { name: 'Tagged', tags: ['Công việc', 'tài chính'], fields: [{ label: 'Mã khách hàng', value: 'KH-7781', type: 'text' }, { label: 'PIN', value: '904512', type: 'hidden' }] }),
    login('l-arch', { name: 'Archived', username: 'octo-old', archived: true, tags: ['Công việc'] }),
    note('n-arch-trash', { name: 'Archived then trashed', archived: true }, '2026-01-01T00:00:00Z'),
  ];

  it('cards are listed, have their own filter, and show brand and last four digits', () => {
    expect(ids(listEntries(more, { type: 'cards' }))).toEqual(['k-visa']);
    expect(listEntries(more, { type: 'cards' })[0]).toMatchObject({ kind: 'card', subtitle: 'Visa •••• 1111' });
    expect(ids(listEntries(more, { type: 'all' }))).toContain('k-visa');
  });

  it('never searches a card number or CVV, but finds the cardholder', () => {
    expect(listEntries(more, { type: 'all' }, '4111111111111111')).toEqual([]);
    expect(listEntries(more, { type: 'all' }, '737')).toEqual([]);
    expect(ids(listEntries(more, { type: 'all' }, 'nguyen van an'))).toContain('k-visa');
  });

  it('a tag filter lists every kind carrying the tag, whatever its case', () => {
    expect(ids(listEntries(more, { type: 'tag', tag: 'tài chính' }))).toEqual(['l-tagged', 'k-visa']);
    expect(ids(listEntries(more, { type: 'tag', tag: 'Công việc' }))).toEqual(['l-tagged']);
  });

  it('search finds tags and custom fields; a hidden field only by its label', () => {
    expect(listEntries(more, { type: 'all' }, 'cong viec')[0]).toMatchObject({ item: { id: 'l-tagged' } });
    const byValue = listEntries(more, { type: 'all' }, 'kh-7781');
    expect(ids(byValue)).toEqual(['l-tagged']);
    expect(byValue[0]!.match!.label(dicts.vi)).toBe('Mã khách hàng');
    expect(ids(listEntries(more, { type: 'all' }, 'pin'))).toContain('l-tagged');
    expect(listEntries(more, { type: 'all' }, '904512')).toEqual([]);
  });

  it('archived items show only under Archive: not in All, kinds, tags, or search', () => {
    expect(ids(listEntries(more, { type: 'archive' }))).toEqual(['l-arch']);
    for (const f of [{ type: 'all' }, { type: 'logins' }, { type: 'tag', tag: 'Công việc' }, { type: 'category', id: null }] as const) expect(ids(listEntries(more, f))).not.toContain('l-arch');
    expect(listEntries(more, { type: 'all' }, 'octo-old')).toEqual([]);
    expect(ids(listEntries(more, { type: 'archive' }, 'octo-old'))).toEqual(['l-arch']);
  });

  it('a trashed item is in the trash even if it was archived', () => {
    expect(ids(listEntries(more, { type: 'trash' }))).toContain('n-arch-trash');
    expect(ids(listEntries(more, { type: 'archive' }))).not.toContain('n-arch-trash');
  });

  it('counts leave archived items out of everything but the archive', () => {
    const c = vaultCounts(more);
    expect(c).toMatchObject({ all: 7, archive: 1, trash: 3, byKind: { login: 3, note: 2, profile: 1, card: 1 } });
  });
});

describe('groupByLetter', () => {
  it('files by first letter without diacritics; digits and symbols under # at the end', () => {
    expect(['Đà Nẵng', 'ấm áp', ' zalo', '1Password', '', '🔐 két'].map(letterOf)).toEqual(['D', 'A', 'Z', '#', '#', '#']);
    const list = [login('1st'), login('Ánh'), login('apple'), login('Đức'), login('dung'), login('Zalo')];
    const groups = groupByLetter(listEntries(list, { type: 'all' }));
    expect(groups.map((g) => [g.letter, g.entries.map((e) => e.title)])).toEqual([
      ['A', ['Ánh', 'apple']],
      ['D', ['dung', 'Đức']],
      ['Z', ['Zalo']],
      ['#', ['1st']],
    ]);
  });
});

describe('vaultCounts', () => {
  it('counts live items of every kind', () => {
    const c = vaultCounts(items);
    expect(c).toMatchObject({ all: 5, favorites: 2, trash: 2, uncategorized: 3, byKind: { login: 2, note: 2, profile: 1 } });
    expect([...c.byCategory]).toEqual([['c1', 2]]);
  });
});
