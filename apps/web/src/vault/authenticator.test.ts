import type { ItemData, VaultItem } from '@my-password/core';
import { describe, expect, it } from 'vitest';
import { authenticatorEntries } from './authenticator';

const item = (id: string, data: Partial<ItemData> & Record<string, unknown>, deletedAt: string | null = null): VaultItem =>
  ({ id, revision: 1, deletedAt, data: { kind: 'login', name: id, urls: [], username: '', password: '', notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null, ...data } }) as VaultItem;

const KEY = 'JBSWY3DPEHPK3PXP';

describe('authenticatorEntries', () => {
  const items = [
    item('zeta', { name: 'Zeta', totp: KEY }),
    item('alpha', { name: 'alpha', totp: KEY, username: 'me@mail.example', urls: [{ url: 'https://alpha.example', match: 'domain' }] }),
    item('fav', { name: 'Mail', totp: KEY, favorite: true }),
    item('nokey', { name: 'No key' }),
    item('blank', { name: 'Blank', totp: '  ' }),
    item('trashed', { name: 'Trashed', totp: KEY }, '2026-01-01T00:00:00Z'),
    item('archived', { name: 'Archived', totp: KEY, archived: true }),
    item('note', { kind: 'note', name: 'Note', notes: '' }),
  ];

  it('lists logins with a 2FA key, favourites first then by name, without trash or archive', () => {
    expect(authenticatorEntries(items, '').map((e) => e.id)).toEqual(['fav', 'alpha', 'zeta']);
  });

  it('filters by name, username or site, ignoring case and accents', () => {
    expect(authenticatorEntries(items, 'ALPHA.example').map((e) => e.id)).toEqual(['alpha']);
    expect(authenticatorEntries(items, 'me@mail').map((e) => e.id)).toEqual(['alpha']);
    expect(authenticatorEntries([item('vn', { name: 'Ngân hàng', totp: KEY })], 'ngan').map((e) => e.id)).toEqual(['vn']);
  });

  it('keeps what a card needs, including the site to show', () => {
    expect(authenticatorEntries(items, 'alpha')[0]).toEqual({ id: 'alpha', name: 'alpha', username: 'me@mail.example', url: 'https://alpha.example', secret: KEY, favorite: false });
  });
});
