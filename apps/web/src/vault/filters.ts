import { type LoginData, type NoteData, type ProfileData, type VaultItem, isArchived, isCategory, isLogin, isNote, isProfile, registrableDomain } from '@my-password/core';

export type Filter =
  | { type: 'all' }
  | { type: 'favorites' }
  | { type: 'category'; id: string | null }
  | { type: 'site'; domain: string }
  | { type: 'trash' }
  | { type: 'logins' }
  | { type: 'profiles' }
  | { type: 'notes' }
  | { type: 'cards' }
  | { type: 'tag'; tag: string }
  | { type: 'archive' };

export type LoginItem = VaultItem & { data: LoginData };

/** Lowercase, strip Vietnamese and other diacritics (đ → d). */
export const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase();

export const itemDomains = (d: LoginData) =>
  [...new Set(d.urls.map((u) => registrableDomain(u.url)).filter((x): x is string => !!x))];

export function applyFilter(items: VaultItem[], filter: Filter, query: string): LoginItem[] {
  const categoryIds = new Set(items.filter((i) => isCategory(i.data) && !i.deletedAt).map((i) => i.id));
  const q = fold(query.trim());
  return items
    .filter((i): i is LoginItem => isLogin(i.data))
    .filter((i) => (filter.type === 'trash' ? !!i.deletedAt : !i.deletedAt))
    .filter((i) => {
      const d = i.data;
      switch (filter.type) {
        case 'favorites':
          return d.favorite;
        case 'category':
          return filter.id === null ? !d.categoryId || !categoryIds.has(d.categoryId) : d.categoryId === filter.id;
        case 'site':
          return itemDomains(d).includes(filter.domain);
        case 'profiles':
        case 'notes':
          return false;
        default:
          return true;
      }
    })
    .filter((i) => !q || [i.data.name, i.data.username, ...i.data.urls.map((u) => u.url)].some((f) => fold(f).includes(q)))
    .sort((a, b) => a.data.name.localeCompare(b.data.name, 'vi', { sensitivity: 'base' }));
}

export function siteGroups(items: VaultItem[]): { domain: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const i of items) {
    if (i.deletedAt || !isLogin(i.data) || isArchived(i.data)) continue;
    for (const d of itemDomains(i.data)) counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  return [...counts].map(([domain, count]) => ({ domain, count })).sort((a, b) => a.domain.localeCompare(b.domain));
}

export function categories(items: VaultItem[]) {
  return items
    .filter((i) => isCategory(i.data) && !i.deletedAt)
    .map((i) => ({ id: i.id, name: (i.data as { name: string }).name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' }));
}

export type ProfileItem = VaultItem & { data: ProfileData };

/** Profiles: live ones, or the trashed ones when `trash` is true. */
export function profileItems(items: VaultItem[], trash = false): ProfileItem[] {
  return items
    .filter((i): i is ProfileItem => isProfile(i.data) && (trash ? !!i.deletedAt : !i.deletedAt))
    .sort((a, b) => a.data.name.localeCompare(b.data.name, 'vi', { sensitivity: 'base' }));
}

export type NoteItem = VaultItem & { data: NoteData };

/** Notes matching the search, live or trashed. */
export function noteItems(items: VaultItem[], query: string, trash = false): NoteItem[] {
  const q = fold(query.trim());
  return items
    .filter((i): i is NoteItem => isNote(i.data) && (trash ? !!i.deletedAt : !i.deletedAt))
    .filter((i) => !q || fold(i.data.name).includes(q) || fold(i.data.notes).includes(q))
    .sort((a, b) => a.data.name.localeCompare(b.data.name, 'vi', { sensitivity: 'base' }));
}
