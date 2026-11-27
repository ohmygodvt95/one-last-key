import { type VaultItem, fieldsOf, hasTag, isArchived, isCategory, isLogin, tagsOf } from '@my-password/core';
import type { Dict } from '../i18n';
import { type Filter, fold, itemDomains } from './filters';
import { excerpt } from './highlight';
import { type KindId, type ListItem, type SearchField, isFavorite, isListItem, kindOf } from './kinds';

export type Sort = 'name' | 'recent';

/** One row of the unified list. */
export type Entry = {
  item: ListItem;
  kind: KindId;
  /** The item's name as stored (may be empty: show the kind's "untitled" label). */
  title: string;
  subtitle: string;
  /** Set when the search matched somewhere the row does not show (notes, an address, a profile field). */
  match: { label: (t: Dict) => string; text: string } | null;
};

const byName = (a: Entry, b: Entry) => a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' }) || a.item.id.localeCompare(b.item.id);
// The server hands out revisions from one counter per vault, so a higher revision is a later change.
const byRecent = (a: Entry, b: Entry) => b.item.revision - a.item.revision || byName(a, b);

const liveCategoryIds = (items: VaultItem[]) => new Set(items.filter((i) => isCategory(i.data) && !i.deletedAt).map((i) => i.id));

function inFilter(i: ListItem, filter: Filter, categories: Set<string>): boolean {
  const d = i.data;
  switch (filter.type) {
    case 'all':
    case 'trash':
    case 'archive':
      return true;
    case 'tag':
      return hasTag(d, filter.tag);
    case 'favorites':
      return isFavorite(d);
    case 'logins':
    case 'notes':
    case 'profiles':
    case 'cards':
      return kindOf(d).filter.type === filter.type;
    case 'category':
      return filter.id === null ? !d.categoryId || !categories.has(d.categoryId) : d.categoryId === filter.id;
    case 'site':
      return isLogin(d) && itemDomains(d).includes(filter.domain);
  }
}

/** Where an item lives: the trash, the archive, or the vault proper. Every filter shows exactly one of them. */
const placeOf = (i: VaultItem): 'trash' | 'archive' | 'vault' => (i.deletedAt ? 'trash' : isArchived(i.data) ? 'archive' : 'vault');
const placeFor = (f: Filter) => (f.type === 'trash' ? 'trash' : f.type === 'archive' ? 'archive' : 'vault');

/** What search looks at on any kind: tags, and custom fields (a hidden field only by its label). */
function extraSearchFields(i: ListItem): SearchField[] {
  return [
    ...tagsOf(i.data).map((tag) => ({ label: (t: Dict) => t.tags, value: tag })),
    ...fieldsOf(i.data).map((f) => ({ label: () => f.label, value: f.type === 'hidden' ? f.label : `${f.value} ${f.label}` })),
  ];
}

/**
 * The items a filter shows, of every kind, narrowed by the search and sorted.
 * Archived items appear only under Archive, trashed ones only under Trash.
 * Search ignores case and diacritics and looks at the name, the row's second line, the
 * kind's other text fields, tags and custom fields (never secrets). With a query, name matches come first.
 */
export function listEntries(items: VaultItem[], filter: Filter, query = '', sort: Sort = 'name'): Entry[] {
  const categories = liveCategoryIds(items);
  const q = fold(query.trim());
  const ranked: { e: Entry; rank: number }[] = [];
  for (const i of items) {
    if (!isListItem(i)) continue;
    if (placeOf(i) !== placeFor(filter)) continue;
    if (!inFilter(i, filter, categories)) continue;
    const def = kindOf(i.data);
    const e: Entry = { item: i, kind: def.kind, title: i.data.name, subtitle: def.subtitle(i.data), match: null };
    if (!q) {
      ranked.push({ e, rank: 0 });
      continue;
    }
    const title = fold(e.title);
    if (title.startsWith(q)) ranked.push({ e, rank: 0 });
    else if (title.includes(q)) ranked.push({ e, rank: 1 });
    else if (fold(e.subtitle).includes(q)) ranked.push({ e, rank: 2 });
    else {
      const hit = [...def.searchFields(i.data), ...extraSearchFields(i)].find((f) => fold(f.value).includes(q));
      if (!hit) continue;
      e.match = { label: hit.label, text: excerpt(hit.value, query) };
      ranked.push({ e, rank: 3 });
    }
  }
  const order = sort === 'recent' ? byRecent : byName;
  return ranked.sort((a, b) => a.rank - b.rank || order(a.e, b.e)).map((r) => r.e);
}

/** The heading an entry files under: A–Z without diacritics (Đ → D), "#" for anything else. */
export function letterOf(title: string): string {
  const c = fold(title.trim()).charAt(0).toUpperCase();
  return c >= 'A' && c <= 'Z' ? c : '#';
}

/** Consecutive entries grouped by first letter (pass a list sorted by name). */
export function groupByLetter(entries: Entry[]): { letter: string; entries: Entry[] }[] {
  const groups: { letter: string; entries: Entry[] }[] = [];
  for (const e of entries) {
    const letter = letterOf(e.title);
    const last = groups[groups.length - 1];
    if (last && last.letter === letter) last.entries.push(e);
    else groups.push({ letter, entries: [e] });
  }
  // "#" sorts before letters in some locales and after in others; always show it last.
  const hash = groups.filter((g) => g.letter === '#').flatMap((g) => g.entries);
  const rest = groups.filter((g) => g.letter !== '#');
  return hash.length ? [...rest, { letter: '#', entries: hash }] : rest;
}

export type VaultCounts = {
  all: number;
  favorites: number;
  trash: number;
  archive: number;
  uncategorized: number;
  byKind: Record<KindId, number>;
  byCategory: Map<string, number>;
};

/** The numbers next to the sidebar rows. */
export function vaultCounts(items: VaultItem[]): VaultCounts {
  const categories = liveCategoryIds(items);
  const c: VaultCounts = { all: 0, favorites: 0, trash: 0, archive: 0, uncategorized: 0, byKind: { login: 0, note: 0, profile: 0, card: 0 }, byCategory: new Map() };
  for (const i of items) {
    if (!isListItem(i)) continue;
    if (i.deletedAt) {
      c.trash++;
      continue;
    }
    if (isArchived(i.data)) {
      c.archive++;
      continue;
    }
    c.all++;
    c.byKind[i.data.kind]++;
    if (isFavorite(i.data)) c.favorites++;
    const cat = i.data.categoryId;
    if (cat && categories.has(cat)) c.byCategory.set(cat, (c.byCategory.get(cat) ?? 0) + 1);
    else c.uncategorized++;
  }
  return c;
}
