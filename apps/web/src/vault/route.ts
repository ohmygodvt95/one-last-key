import type { Filter } from './filters';

export const SETTINGS_SECTIONS = ['security', 'import', 'export', 'account'] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

/** The sections of the user guide, in reading order; each is a linkable address (/guide/health). */
export const GUIDE_SECTIONS = ['start', 'items', 'organize', 'search', 'shortcuts', 'generator', 'health', '2fa', 'archive', 'import-export', 'extension', 'security', 'sync'] as const;
export type GuideSection = (typeof GUIDE_SECTIONS)[number];

/**
 * Where the vault is: which screen, which filter, which item is open.
 * It lives in the address bar (History API, no router library), so Back and reload keep the place.
 *
 *   /                      all items            /sites      list of sites
 *   /favorites             favourites           /health     password health
 *   /authenticator         every 2FA code
 *   /logins /notes /profiles   one item kind    /settings[/security|import|export|account]
 *   /category/<id>         a category (/category/none: uncategorized)
 *   /site/<domain>         logins of one site
 *   /cards                 payment cards        /archive    archived items
 *   /tag/<name>            items with a tag
 *   /trash                 the trash
 *   /guide[/<section>]     the user guide (sections: GUIDE_SECTIONS)
 *   …/i/<itemId>           any list above with an item open
 *
 * /callback, /silent and /privacy belong to sign-in and the terms page and are never produced here.
 * To add a list view: add the variant to `Filter`, a segment below, and a row in the sidebar.
 */
export type Route =
  | { view: 'list'; filter: Filter; itemId: string | null }
  | { view: 'sites' }
  | { view: 'health' }
  | { view: 'authenticator' }
  | { view: 'settings'; section: SettingsSection | null }
  | { view: 'guide'; section: GuideSection | null };

export const HOME: Route = { view: 'list', filter: { type: 'all' }, itemId: null };

/** List filters that are a single fixed path segment. */
const SIMPLE = ['favorites', 'logins', 'notes', 'profiles', 'cards', 'archive', 'trash'] as const;
const NONE = 'none';
const enc = encodeURIComponent;

function filterSegments(f: Filter): string[] {
  switch (f.type) {
    case 'all':
      return [];
    case 'category':
      // "~" keeps a real id that happens to be "none" apart from the uncategorized bucket.
      return ['category', f.id === null ? NONE : f.id === NONE ? '~none' : enc(f.id)];
    case 'site':
      return ['site', enc(f.domain)];
    case 'tag':
      return ['tag', enc(f.tag)];
    default:
      return [f.type];
  }
}

export function routePath(r: Route): string {
  if (r.view === 'sites') return '/sites';
  if (r.view === 'health') return '/health';
  if (r.view === 'authenticator') return '/authenticator';
  if (r.view === 'settings') return r.section ? `/settings/${r.section}` : '/settings';
  if (r.view === 'guide') return r.section ? `/guide/${r.section}` : '/guide';
  const segs = filterSegments(r.filter);
  if (r.itemId) segs.push('i', enc(r.itemId));
  return `/${segs.join('/')}`;
}

export function parseRoute(pathname: string): Route {
  let segs: string[];
  try {
    segs = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return HOME; // malformed escape
  }
  const [head, ...rest] = segs;
  if (head === 'sites' && rest.length === 0) return { view: 'sites' };
  if (head === 'health' && rest.length === 0) return { view: 'health' };
  if (head === 'authenticator' && rest.length === 0) return { view: 'authenticator' };
  if (head === 'settings') {
    const section = rest.length === 1 ? SETTINGS_SECTIONS.find((s) => s === rest[0]) : undefined;
    return { view: 'settings', section: section ?? null };
  }
  if (head === 'guide') {
    const section = rest.length === 1 ? GUIDE_SECTIONS.find((s) => s === rest[0]) : undefined;
    return { view: 'guide', section: section ?? null };
  }

  let filter: Filter;
  let tail: string[];
  if (head === undefined || head === 'i') {
    filter = { type: 'all' };
    tail = segs;
  } else if ((SIMPLE as readonly string[]).includes(head)) {
    filter = { type: head as (typeof SIMPLE)[number] };
    tail = rest;
  } else if (head === 'category' && rest[0] !== undefined) {
    filter = { type: 'category', id: rest[0] === NONE ? null : rest[0] === '~none' ? NONE : rest[0] };
    tail = rest.slice(1);
  } else if (head === 'site' && rest[0] !== undefined) {
    filter = { type: 'site', domain: rest[0] };
    tail = rest.slice(1);
  } else if (head === 'tag' && rest[0] !== undefined) {
    filter = { type: 'tag', tag: rest[0] };
    tail = rest.slice(1);
  } else {
    return HOME;
  }
  if (tail.length === 0) return { view: 'list', filter, itemId: null };
  if (tail.length === 2 && tail[0] === 'i' && tail[1]) return { view: 'list', filter, itemId: tail[1] };
  return HOME;
}

export const sameRoute = (a: Route, b: Route) => routePath(a) === routePath(b);
