import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GUIDE_SECTIONS, type Route, parseRoute, routePath, sameRoute } from './route';
import { useRoute } from './useRoute';

const list = (filter: Extract<Route, { view: 'list' }>['filter'], itemId: string | null = null): Route => ({ view: 'list', filter, itemId });

const CASES: [string, Route][] = [
  ['/', list({ type: 'all' })],
  ['/i/abc-123', list({ type: 'all' }, 'abc-123')],
  ['/favorites', list({ type: 'favorites' })],
  ['/logins/i/x1', list({ type: 'logins' }, 'x1')],
  ['/notes', list({ type: 'notes' })],
  ['/profiles', list({ type: 'profiles' })],
  ['/trash/i/gone', list({ type: 'trash' }, 'gone')],
  ['/category/c-1', list({ type: 'category', id: 'c-1' })],
  ['/category/none/i/x', list({ type: 'category', id: null }, 'x')],
  ['/site/github.com', list({ type: 'site', domain: 'github.com' })],
  ['/site/vietcombank.com.vn/i/7', list({ type: 'site', domain: 'vietcombank.com.vn' }, '7')],
  ['/cards', list({ type: 'cards' })],
  ['/archive/i/a1', list({ type: 'archive' }, 'a1')],
  ['/tag/work', list({ type: 'tag', tag: 'work' })],
  ['/tag/C%C3%B4ng%20vi%E1%BB%87c%2F2026/i/9', list({ type: 'tag', tag: 'Công việc/2026' }, '9')],
  ['/sites', { view: 'sites' }],
  ['/health', { view: 'health' }],
  ['/authenticator', { view: 'authenticator' }],
  ['/settings', { view: 'settings', section: null }],
  ['/settings/import', { view: 'settings', section: 'import' }],
];

describe('route', () => {
  it.each(CASES)('%s round-trips', (path, route) => {
    expect(parseRoute(path)).toEqual(route);
    expect(routePath(route)).toBe(path);
  });

  it('escapes ids and domains', () => {
    const r = list({ type: 'category', id: 'a/b c' }, 'i?d');
    expect(routePath(r)).toBe('/category/a%2Fb%20c/i/i%3Fd');
    expect(parseRoute(routePath(r))).toEqual(r);
  });

  it('a category literally called "none" does not collide with uncategorized', () => {
    const r = list({ type: 'category', id: 'none' });
    expect(routePath(r)).not.toBe('/category/none');
    expect(parseRoute(routePath(r))).toEqual(r);
  });

  it('unknown or reserved paths fall back to All', () => {
    for (const p of ['/nope', '/callback', '/silent', '/privacy', '/settings/whatever/x', '/category', '/site', '/favorites/extra', '/i', '/%E0%A4%A']) {
      const r = parseRoute(p);
      expect(r.view === 'settings' ? 'settings' : r).toEqual(p.startsWith('/settings') ? 'settings' : list({ type: 'all' }));
    }
  });

  it('ignores a trailing slash', () => {
    expect(parseRoute('/favorites/')).toEqual(list({ type: 'favorites' }));
  });

  it('sameRoute compares by value', () => {
    expect(sameRoute(list({ type: 'category', id: 'a' }, 'x'), list({ type: 'category', id: 'a' }, 'x'))).toBe(true);
    expect(sameRoute(list({ type: 'all' }), list({ type: 'all' }, 'x'))).toBe(false);
  });
});

describe('guide routes', () => {
  it('round-trips the guide and each of its sections', () => {
    expect(routePath({ view: 'guide', section: null })).toBe('/guide');
    expect(parseRoute('/guide')).toEqual({ view: 'guide', section: null });
    for (const section of GUIDE_SECTIONS) {
      const r: Route = { view: 'guide', section };
      expect(parseRoute(routePath(r))).toEqual(r);
    }
    expect(routePath({ view: 'guide', section: 'import-export' })).toBe('/guide/import-export');
  });

  it('an unknown section falls back to the top of the guide', () => {
    expect(parseRoute('/guide/nope')).toEqual({ view: 'guide', section: null });
    expect(parseRoute('/guide/health/extra')).toEqual({ view: 'guide', section: null });
  });
});

describe('useRoute', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('starts from the address bar, pushes and replaces history', () => {
    window.history.replaceState(null, '', '/favorites/i/a');
    const { result } = renderHook(() => useRoute());
    expect(result.current.route).toEqual(list({ type: 'favorites' }, 'a'));

    const before = window.history.length;
    act(() => result.current.navigate({ view: 'health' }));
    expect(window.location.pathname).toBe('/health');
    expect(window.history.length).toBe(before + 1);

    act(() => result.current.navigate({ view: 'settings', section: 'export' }, { replace: true }));
    expect(window.location.pathname).toBe('/settings/export');
    expect(window.history.length).toBe(before + 1);

    // Navigating to where we already are adds nothing.
    act(() => result.current.navigate({ view: 'settings', section: 'export' }));
    expect(window.history.length).toBe(before + 1);
  });

  it('rewrites an address it does not know to the route it resolved to', () => {
    window.history.replaceState(null, '', '/no/such/place');
    const { result } = renderHook(() => useRoute());
    expect(result.current.route).toEqual(list({ type: 'all' }));
    expect(window.location.pathname).toBe('/');
  });

  it('follows Back/Forward', () => {
    const { result } = renderHook(() => useRoute());
    act(() => result.current.navigate(list({ type: 'notes' })));
    act(() => {
      window.history.replaceState(null, '', '/trash');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.route).toEqual(list({ type: 'trash' }));
  });

  it('a guard can veto navigation and Back; the address bar is put back', async () => {
    let allow = false;
    const { result } = renderHook(() => useRoute(async () => allow));
    await act(async () => result.current.navigate(list({ type: 'notes' })));
    expect(window.location.pathname).toBe('/');
    expect(result.current.route).toEqual(list({ type: 'all' }));

    await act(async () => {
      window.history.pushState(null, '', '/trash'); // what the browser does before popstate
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.route).toEqual(list({ type: 'all' }));
    expect(window.location.pathname).toBe('/');

    allow = true;
    await act(async () => result.current.navigate(list({ type: 'notes' })));
    expect(window.location.pathname).toBe('/notes');
    expect(result.current.route).toEqual(list({ type: 'notes' }));
  });
});
