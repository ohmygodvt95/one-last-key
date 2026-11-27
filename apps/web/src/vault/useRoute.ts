import { useCallback, useEffect, useRef, useState } from 'react';
import { type Route, parseRoute, routePath } from './route';

/** Asked before leaving the current route; resolve false to stay (e.g. an unsaved form). */
export type RouteGuard = (next: Route) => boolean | Promise<boolean>;

/**
 * The vault's route, kept in step with the address bar.
 * `navigate` pushes a history entry (or replaces the current one); Back/Forward are followed.
 */
export function useRoute(guard?: RouteGuard) {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname));
  const current = useRef(route);
  current.current = route;
  const guardRef = useRef(guard);
  guardRef.current = guard;

  const navigate = useCallback((next: Route, opts: { replace?: boolean; force?: boolean } = {}): void => {
    const path = routePath(next);
    if (path === routePath(current.current) && path === window.location.pathname) return;
    const go = () => {
      if (opts.replace) window.history.replaceState(null, '', path);
      else window.history.pushState(null, '', path);
      current.current = next;
      setRoute(next);
    };
    // Without a guard (or with a synchronous yes) the move happens at once, so key handlers can rely on it.
    const verdict = opts.force || !guardRef.current ? true : guardRef.current(next);
    if (verdict === true) go();
    else if (verdict !== false) void verdict.then((ok) => ok && go());
  }, []);

  // An address this app does not produce (a typo, an old link) is rewritten to the route it resolved to.
  useEffect(() => {
    const path = routePath(current.current);
    if (path !== window.location.pathname) window.history.replaceState(null, '', path);
  }, []);

  useEffect(() => {
    const onPop = async () => {
      const next = parseRoute(window.location.pathname);
      const stay = routePath(current.current);
      if (routePath(next) === stay) return;
      if (guardRef.current && !(await guardRef.current(next))) {
        // The browser has already moved; put the address back where the form is.
        window.history.pushState(null, '', stay);
        return;
      }
      current.current = next;
      setRoute(next);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  return { route, navigate };
}
