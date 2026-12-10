import { registrableDomain } from '@my-password/core';
import type { ItemSummary, ListResult } from '../shared/messages';

export type TabId = 'page' | 'favorites' | 'recent' | 'all' | 'codes' | 'generator';
export type ListTab = Exclude<TabId, 'generator' | 'codes'>;

/** Lowercase without Vietnamese or other diacritics, so "tai khoan" finds "Tài khoản". */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase();

/** Logins the popup may fill into the page it was opened over.
 * An https login on an http page is left out: only the in-page menu can ask for the second confirmation. */
export function fillableIds(data: Pick<ListResult, 'current'> | null): ReadonlySet<string> {
  return new Set((data?.current ?? []).filter((i) => !i.insecure).map((i) => i.id));
}

/** What clicking a row (or Enter on it) does: fill when the login belongs to the page, otherwise copy its password. A card copies its number. */
export function primaryAction(item: Pick<ItemSummary, 'id' | 'kind'>, fillable: ReadonlySet<string>): 'fill' | 'copyPassword' | 'copyCardNumber' {
  if (item.kind === 'card') return 'copyCardNumber';
  return fillable.has(item.id) ? 'fill' : 'copyPassword';
}

/** The second line of a card row: "Visa •••• 1111", or the holder when there is no number. */
export const cardLine = (c: NonNullable<ItemSummary['card']>) => [c.brand, c.last4 && `•••• ${c.last4}`].filter(Boolean).join(' ') || c.cardholder;

/** Until a tab is picked: the current page when it has logins, otherwise everything. */
export const defaultTab = (data: Pick<ListResult, 'current'> | null): ListTab => (data?.current.length ? 'page' : 'all');

export type Labels = { thisPage: string; favorites: string; recent: string; allItems: string; uncategorized: string; otherResults: string };
export type Group = { id: string | null; name: string; count: number };
export type Section = { id: 'scope' | 'here' | 'elsewhere'; title: string; count: number; items: ItemSummary[]; groups: Group[] };
export type View = {
  sections: Section[];
  /** True inside a category: the heading offers the way back to the list of categories. */
  back: boolean;
  /** Which empty message applies when there is nothing to show. */
  empty: 'none' | 'noResults' | ListTab;
};
export type Entry = { type: 'item'; item: ItemSummary } | { type: 'category'; group: Group };

/**
 * What the list shows for a tab, a category inside "All" (`undefined` = the list of categories,
 * `null` = uncategorized) and a search. A search always covers the whole vault: matches of the
 * current scope first, then everything else.
 */
export function buildView(data: ListResult, at: { tab: ListTab; category: string | null | undefined; query: string }, labels: Labels): View {
  const known = new Set(data.categories.map((c) => c.id));
  const inCategory = (id: string | null) => data.all.filter((i) => (id === null ? !i.categoryId || !known.has(i.categoryId) : i.categoryId === id));
  const groups: Group[] = [...data.categories.map((c) => ({ id: c.id as string | null, name: c.name, count: inCategory(c.id).length })), { id: null, name: labels.uncategorized, count: inCategory(null).length }].filter(
    (g) => g.count > 0,
  );
  // Categories only help when there is more than one group to choose from.
  const grouped = at.tab === 'all' && data.categories.length > 0 && groups.length > 1;
  const inGroup = grouped && at.category !== undefined;
  const byId = new Map(data.all.map((i) => [i.id, i]));
  const base: Record<ListTab, ItemSummary[]> = {
    page: data.current,
    favorites: data.all.filter((i) => i.favorite),
    recent: data.recent.map((id) => byId.get(id)).filter((i): i is ItemSummary => !!i),
    all: data.all,
  };
  const scope = inGroup ? inCategory(at.category!) : base[at.tab];
  const domain = data.pageUrl ? (registrableDomain(data.pageUrl) ?? '') : '';
  const title =
    at.tab === 'page' ? `${labels.thisPage}${domain ? ` · ${domain}` : ''}` : inGroup ? (groups.find((g) => g.id === at.category)?.name ?? labels.uncategorized) : { favorites: labels.favorites, recent: labels.recent, all: labels.allItems }[at.tab];
  const section = (id: Section['id'], heading: string, items: ItemSummary[], gs: Group[] = []): Section => ({ id, title: heading, count: items.length, items, groups: gs });

  const q = fold(at.query.trim());
  if (q) {
    // A card is found by what its row shows: name, brand, last four digits, holder. Never by the full number.
    const matches = (i: ItemSummary) => [i.name, i.username, i.url, i.card?.brand ?? '', i.card?.last4 ?? '', i.card?.cardholder ?? ''].some((f) => fold(f).includes(q));
    const here = scope.filter(matches);
    const seen = new Set(here.map((i) => i.id));
    const elsewhere = data.all.filter((i) => !seen.has(i.id) && matches(i));
    const sections = [section('here', title, here), section('elsewhere', labels.otherResults, elsewhere)].filter((s) => s.items.length > 0);
    return { sections, back: false, empty: sections.length ? 'none' : 'noResults' };
  }
  if (grouped && !inGroup) return { sections: [{ ...section('scope', title, []), count: data.all.length, groups }], back: false, empty: 'none' };
  return { sections: [section('scope', title, scope)], back: inGroup, empty: scope.length ? 'none' : at.tab };
}

/** Everything the arrow keys walk through, top to bottom. */
export function entriesOf(view: View): Entry[] {
  return view.sections.flatMap((s) => [...s.groups.map((group): Entry => ({ type: 'category', group })), ...s.items.map((item): Entry => ({ type: 'item', item }))]);
}

const PAGE = 6;

/** The highlighted row after a key: arrows wrap around, PageUp/PageDown stop at the ends. */
export function moveIndex(index: number, count: number, key: string): number {
  if (count <= 0) return 0;
  const i = Math.min(Math.max(index, 0), count - 1);
  switch (key) {
    case 'ArrowDown':
      return (i + 1) % count;
    case 'ArrowUp':
      return (i - 1 + count) % count;
    case 'PageDown':
      return Math.min(count - 1, i + PAGE);
    case 'PageUp':
      return Math.max(0, i - PAGE);
    default:
      return i;
  }
}

/** The Authenticator tab: logins that hold a 2FA key, favourites first then by name, following the search box. */
export function codeItems(data: Pick<ListResult, 'all'>, query: string): ItemSummary[] {
  const q = fold(query.trim());
  return data.all
    .filter((i) => i.kind === 'login' && i.hasTotp)
    .filter((i) => !q || [i.name, i.username, i.url].some((f) => fold(f).includes(q)))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}
