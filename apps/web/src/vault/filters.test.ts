import type { CategoryData, LoginData, VaultItem } from '@my-password/core';
import { describe, expect, it } from 'vitest';
import { applyFilter, siteGroups } from './filters';

const login = (id: string, over: Partial<LoginData> = {}, deletedAt: string | null = null): VaultItem => ({
  id, revision: 1, deletedAt,
  data: { kind: 'login', name: id, urls: [], username: '', password: '', notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null, ...over },
});
const cat = (id: string, name: string): VaultItem => ({ id, revision: 1, deletedAt: null, data: { kind: 'category', name } satisfies CategoryData });

const items = [
  login('b', { name: 'Mật Khẩu Ngân Hàng', urls: [{ url: 'https://ib.vietcombank.com.vn', match: 'domain' }], categoryId: 'c1' }),
  login('a', { name: 'GitHub', username: 'octo', urls: [{ url: 'https://github.com/login', match: 'domain' }], favorite: true }),
  login('c', { name: 'Gmail', urls: [{ url: 'https://accounts.google.com', match: 'domain' }, { url: 'https://mail.google.com', match: 'host' }] }),
  login('d', { name: 'Old', urls: [{ url: 'https://github.com', match: 'domain' }] }, '2026-01-01T00:00:00Z'),
  cat('c1', 'Ngân hàng'),
];
const names = (r: VaultItem[]) => r.map((i) => (i.data as LoginData).name);

describe('applyFilter', () => {
  it('all hides deleted and categories, sorted by name', () => {
    expect(names(applyFilter(items, { type: 'all' }, ''))).toEqual(['GitHub', 'Gmail', 'Mật Khẩu Ngân Hàng']);
  });
  it('search ignores case and diacritics', () => {
    expect(names(applyFilter(items, { type: 'all' }, 'mat khau'))).toEqual(['Mật Khẩu Ngân Hàng']);
    expect(names(applyFilter(items, { type: 'all' }, 'OCTO'))).toEqual(['GitHub']);
    expect(names(applyFilter(items, { type: 'all' }, 'mail.google'))).toEqual(['Gmail']);
  });
  it('trash only shows deleted', () => {
    expect(names(applyFilter(items, { type: 'trash' }, ''))).toEqual(['Old']);
  });
  it('category null shows uncategorized', () => {
    expect(names(applyFilter(items, { type: 'category', id: null }, ''))).toEqual(['GitHub', 'Gmail']);
    expect(names(applyFilter(items, { type: 'category', id: 'c1' }, ''))).toEqual(['Mật Khẩu Ngân Hàng']);
  });
  it('items whose category was deleted count as uncategorized', () => {
    const orphan = [login('x', { categoryId: 'gone' }), cat('c1', 'Ngân hàng')];
    expect(names(applyFilter(orphan, { type: 'category', id: null }, ''))).toEqual(['x']);
  });
  it('favorites and site', () => {
    expect(names(applyFilter(items, { type: 'favorites' }, ''))).toEqual(['GitHub']);
    expect(names(applyFilter(items, { type: 'site', domain: 'google.com' }, ''))).toEqual(['Gmail']);
  });
});

describe('siteGroups', () => {
  it('counts by registrable domain, once per item, excluding trash', () => {
    expect(siteGroups(items)).toEqual([
      { domain: 'github.com', count: 1 },
      { domain: 'google.com', count: 1 },
      { domain: 'vietcombank.com.vn', count: 1 },
    ]);
  });
});

describe('profileItems', () => {
  it('separates live and trashed profiles, sorted by name', async () => {
    const { profileItems } = await import('./filters');
    const p = (id: string, name: string, deletedAt: string | null = null): VaultItem => ({ id, revision: 1, deletedAt, data: { kind: 'profile', name, categoryId: null, fullName: '', email: '', phone: '', company: '', address1: '', address2: '', city: '', state: '', postalCode: '', country: '' } });
    const all = [p('1', 'Work'), p('2', 'Home'), p('3', 'Old', '2026-01-01'), ...items];
    expect(profileItems(all).map((i) => i.data.name)).toEqual(['Home', 'Work']);
    expect(profileItems(all, true).map((i) => i.data.name)).toEqual(['Old']);
    expect(applyFilter(all, { type: 'profiles' }, '')).toEqual([]);
  });
});

describe('noteItems', () => {
  it('searches title and content without accents, separates trash', async () => {
    const { noteItems } = await import('./filters');
    const n = (id: string, name: string, notes: string, deletedAt: string | null = null): VaultItem => ({ id, revision: 1, deletedAt, data: { kind: 'note', name, notes, categoryId: null, favorite: false } });
    const all = [n('1', 'Wifi nhà', 'mật khẩu: 123'), n('2', 'Mã khôi phục', 'abcd'), n('3', 'Cũ', 'x', '2026-01-01'), ...items];
    expect(noteItems(all, '').map((i) => i.data.name)).toEqual(['Mã khôi phục', 'Wifi nhà']);
    expect(noteItems(all, 'mat khau').map((i) => i.id)).toEqual(['1']);
    expect(noteItems(all, '', true).map((i) => i.id)).toEqual(['3']);
  });
});
