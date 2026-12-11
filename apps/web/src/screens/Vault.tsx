import { ApiError, type HealthCheckId, type LoginItem, allTags, duplicateItem, healthIgnores, isLogin, saveTourSeen, tourSeen, withExtras, withPasswordChange } from '@my-password/core';
import { ChevronDown, ChevronLeft, CircleUserRound, Menu as MenuIcon, Plus, WandSparkles } from 'lucide-react';
import { type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Drawer, IconButton, Menu, MenuItem, MenuSeparator, SearchInput, Tooltip, Tour, cx, useConfirm, useToast } from '../components/ui';
import { useCopy } from '../copy';
import { friendlyError } from '../errors';
import { GeneratorDialog } from '../generator/GeneratorDialog';
import { GuideView } from '../guide/GuideView';
import { pageIsClear, tourLabels, tourSteps } from '../guide/tour';
import { useT } from '../i18n';
import { touchRecent, usePref } from '../prefs';
import { useSession } from '../session';
import { SettingsView } from '../settings/SettingsView';
import { AccountMenu } from '../vault/AccountMenu';
import { CategoryManager } from '../vault/CategoryManager';
import { EmptyList, FirstRun, NoSelection } from '../vault/EmptyStates';
import { AuthenticatorView } from '../vault/AuthenticatorView';
import { authenticatorEntries } from '../vault/authenticator';
import { HealthView } from '../vault/HealthView';
import { ItemForm } from '../vault/ItemForm';
import { HealthNotices, ItemView } from '../vault/ItemView';
import { ListPane } from '../vault/ListPane';
import { QuickFind } from '../vault/QuickFind';
import { ShortcutsDialog } from '../vault/ShortcutsDialog';
import { Sidebar } from '../vault/Sidebar';
import { SitesView } from '../vault/SitesView';
import { type Filter, categories as listCategories, siteGroups } from '../vault/filters';
import { KINDS, KIND_ORDER, type KindId, type ListData, type ListItem, isListItem, kindOfFilter } from '../vault/kinds';
import { HOME, type Route, routePath } from '../vault/route';
import { type ShortcutAction, keyContext, resolveShortcut, shortcutKeys } from '../vault/shortcuts';
import { trashWithUndo } from '../vault/trash';
import { listEntries, vaultCounts } from '../vault/unified';
import { useRoute } from '../vault/useRoute';
import { useBreachCheck, useHealthReport } from '../vault/useHealth';
import { useVault } from '../vault/useVault';

export function VaultScreen() {
  const s = useSession();
  return s.store ? <Vault key={s.account?.id} /> : null;
}

/** A form that is open. It belongs to the route it was opened on: navigating anywhere else closes it. */
type Editing = { at: string; id: string | null; kind: KindId; draft: ListData; baseRevision: number; /** A fresh form each time one is opened. */ nonce: number; /** "Add 2FA code": the short login form, back to the Authenticator screen after saving. */ totpOnly?: boolean };

const ALL: Filter = { type: 'all' };
/** A moment for the vault to settle (first sync toast, focus) before the tour takes the screen. */
const TOUR_START_DELAY_MS = 600;

/**
 * The unlocked vault: sidebar, search + add, list, detail. This component only wires things
 * together — the route (useRoute), the list (listEntries), keys (resolveShortcut) — and owns
 * the open form and the dialogs.
 */
function Vault() {
  const t = useT();
  const s = useSession();
  const store = s.store!;
  const toast = useToast();
  const copy = useCopy();
  const { items, errors, sync, syncError } = useVault(store, s.expire);
  const sort = usePref('sort');
  const density = usePref('density');
  const { confirm, dialog: confirmDialog } = useConfirm({ cancelLabel: t.cancel });

  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const [manageOpen, setManageOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [genOpen, setGenOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const focusRow = useRef<string | null>(null);
  const formCount = useRef(0);

  // --- Unsaved changes -----------------------------------------------------
  const dirty = useRef(false);
  /** True when it is fine to leave the open form (nothing changed, or the person agreed to lose it). */
  const mayLeave = useCallback((): boolean | Promise<boolean> => {
    if (!dirty.current) return true;
    return confirm({ title: t.discardTitle, description: t.discardBody, confirmLabel: t.discard, cancelLabel: t.keepEditing, tone: 'danger' }).then((ok) => {
      if (ok) dirty.current = false;
      return ok;
    });
  }, [confirm, t]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  // --- Route ---------------------------------------------------------------
  const { route, navigate } = useRoute(mayLeave); // the guard covers Back/Forward
  const routeRef = useRef(route);
  routeRef.current = route;
  /** In-app navigation: asks before dropping an unsaved form, then moves. */
  const go = useCallback(
    async (target: Route, opts: { replace?: boolean } = {}) => {
      if (!(await mayLeave())) return false;
      navigate(target, { ...opts, force: true });
      return true;
    },
    [mayLeave, navigate],
  );
  const path = routePath(route);
  const activeEditing = editing && editing.at === path ? editing : null;
  useEffect(() => {
    if (editing && editing.at !== path) setEditing(null);
  }, [editing, path]);

  const filter = route.view === 'list' ? route.filter : ALL;
  const itemId = route.view === 'list' ? route.itemId : null;

  // --- Data ----------------------------------------------------------------
  const cats = useMemo(() => listCategories(items), [items]);
  const sites = useMemo(() => siteGroups(items), [items]);
  const counts = useMemo(() => vaultCounts(items), [items]);
  const tags = useMemo(() => allTags(items), [items]);
  const [authQuery, setAuthQuery] = useState('');
  const authAll = useMemo(() => authenticatorEntries(items, ''), [items]);
  const authShown = useMemo(() => (authQuery ? authenticatorEntries(items, authQuery) : authAll), [items, authQuery, authAll]);
  const breach = useBreachCheck(store, items);
  const health = useHealthReport(items, breach.hits);
  const entries = useMemo(() => (route.view === 'list' ? listEntries(items, filter, query, sort) : []), [items, route.view, filter, query, sort]);
  const selected = useMemo(() => (itemId ? (items.find((i): i is ListItem => i.id === itemId && isListItem(i)) ?? null) : null), [items, itemId]);

  // An item or category that is gone (deleted elsewhere, a stale link) drops out of the address.
  useEffect(() => {
    if (route.view !== 'list') return;
    const found = route.itemId ? store.get(route.itemId) : undefined;
    if (route.itemId && !(found && isListItem(found))) navigate({ ...route, itemId: null }, { replace: true, force: true });
    else if (route.filter.type === 'tag' && !tags.some((x) => x.tag.toLocaleLowerCase('vi') === (route.filter as { tag: string }).tag.toLocaleLowerCase('vi')) && !editingRef.current) navigate(HOME, { replace: true, force: true });
    else if (route.filter.type === 'category' && route.filter.id && !cats.some((c) => c.id === (route.filter as { id: string }).id)) navigate(HOME, { replace: true, force: true });
  }, [route, items, cats, tags, store, navigate]);

  useEffect(() => {
    if (selected && !selected.deletedAt) touchRecent(selected.id);
  }, [selected?.id, selected?.deletedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // After keyboard navigation the selected row takes focus, so the next arrow key continues from it.
  useEffect(() => {
    if (!focusRow.current || focusRow.current !== itemId) return;
    document.querySelector<HTMLElement>(`[data-entry-id="${CSS.escape(itemId)}"]`)?.focus({ preventScroll: true });
    focusRow.current = null;
  }, [itemId]);

  // --- Feedback ------------------------------------------------------------
  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) return s.expire();
      toast.show({ id: 'error', message: friendlyError(t, e), tone: 'danger', duration: 7000 });
    },
    [s, t, toast],
  );
  const syncNow = useCallback(() => void sync().then((ok) => ok && toast.show({ id: 'sync', message: t.synced, tone: 'success' })), [sync, t, toast]);
  useEffect(() => {
    if (!syncError) return;
    toast.show({ id: 'sync', message: `${t.syncFailed}. ${friendlyError(t, syncError.error)}`, tone: 'danger', duration: 8000, action: { label: t.retry, onClick: () => void sync() } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncError]);

  // Toasts belong to the unlocked vault: none (and no Undo) outlives a lock or sign-out.
  useEffect(() => () => toast.dismiss(), [toast]);

  // --- Actions -------------------------------------------------------------
  const deselect = (id: string) => {
    const r = routeRef.current;
    if (r.view === 'list' && r.itemId === id) navigate({ ...r, itemId: null }, { replace: true, force: true });
  };

  const select = (id: string, opts: { focus?: boolean } = {}) => {
    if (id === itemId) return; // already open (or being edited)
    if (opts.focus) focusRow.current = id;
    // The first item opened from a list is a history step (Back returns to the list); moving between items is not.
    void go({ view: 'list', filter, itemId: id }, { replace: itemId !== null });
  };

  async function startNew(wanted?: KindId, opts: { totpOnly?: boolean } = {}) {
    const base: Filter = route.view === 'list' && route.filter.type !== 'trash' && route.filter.type !== 'archive' ? route.filter : ALL;
    const kind = wanted ?? kindOfFilter(base) ?? 'login';
    // A list of one kind (or of one site's logins) cannot show another kind: add it under All.
    const fits = (kindOfFilter(base) ?? kind) === kind && (base.type !== 'site' || kind === 'login');
    const target: Route = { view: 'list', filter: fits ? base : ALL, itemId: null };
    const draft = KINDS[kind].empty();
    if (target.filter.type === 'category' && target.filter.id) draft.categoryId = target.filter.id;
    if (target.filter.type === 'favorites' && 'favorite' in draft) draft.favorite = true;
    if (target.filter.type === 'tag') draft.tags = [target.filter.tag];
    if (target.filter.type === 'site' && draft.kind === 'login') draft.urls = [{ url: `https://${target.filter.domain}`, match: 'domain' }];
    if (await go(target)) setEditing({ at: routePath(target), id: null, kind, draft, baseRevision: 0, nonce: ++formCount.current, totpOnly: opts.totpOnly });
  }

  async function startEdit(id: string) {
    const item = store.get(id);
    if (!item || !isListItem(item) || item.deletedAt) return;
    const target: Route = { view: 'list', filter: route.view === 'list' ? route.filter : ALL, itemId: id };
    if (await go(target, { replace: itemId !== null })) setEditing({ at: routePath(target), id, kind: item.data.kind, draft: item.data, baseRevision: item.revision, nonce: ++formCount.current });
  }

  async function save(data: ListData) {
    const e = activeEditing!;
    const prev = e.id ? store.get(e.id)?.data : undefined;
    // Keep the replaced password in the item's history.
    const next = isLogin(data) ? withPasswordChange(prev && isLogin(prev) ? prev : undefined, data) : data;
    let saved;
    try {
      saved = await store.save(e.id, next, e.id ? e.baseRevision : undefined);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return s.expire();
      throw err; // the form shows it
    }
    dirty.current = false;
    setEditing(null);
    navigate(e.totpOnly ? { view: 'authenticator' } : { view: 'list', filter, itemId: saved.id }, { replace: true, force: true });
    if (e.id && saved.id !== e.id) toast.show({ id: 'save', message: t.conflictSaved, duration: 12000 });
    else toast.show({ id: 'save', message: t.saved, tone: 'success' });
  }

  const cancelEdit = async () => {
    if (await mayLeave()) setEditing(null);
  };

  const toggleFavorite = (item: ListItem) => {
    if (!('favorite' in item.data)) return;
    store.save(item.id, { ...item.data, favorite: !item.data.favorite }, item.revision).catch(fail);
  };
  const trash = (id: string) => void trashWithUndo({ store, id, toast, t, onError: fail }).then((ok) => ok && deselect(id));
  const restore = (id: string) =>
    store.restore(id).then(() => {
      deselect(id);
      toast.show({ id: 'trash', message: t.restored, tone: 'success' });
    }, fail);
  const purge = (id: string) =>
    store.purge(id).then(() => {
      deselect(id);
      toast.show({ id: 'trash', message: t.deletedForever });
    }, fail);

  /** Archived items leave every list but the archive; unarchiving puts them back. Either way: one click to undo. */
  const setArchived = (item: ListItem, archived: boolean) => {
    const flip = (id: string, to: boolean) => {
      const cur = store.get(id);
      return cur && !cur.deletedAt ? store.save(id, withExtras(cur.data, { archived: to }), cur.revision) : Promise.resolve(null);
    };
    flip(item.id, archived).then(() => {
      deselect(item.id);
      toast.show({ id: 'archive', message: archived ? t.archived : t.unarchived, duration: 8000, action: { label: t.undo, onClick: () => void flip(item.id, !archived).catch(fail) } });
    }, fail);
  };
  /** Saves a copy as a new item and opens it. */
  const duplicate = (item: ListItem) => {
    store.save(null, duplicateItem(item.data, t.copyOf)).then((copy) => {
      const here = routeRef.current;
      const stay = here.view === 'list' && here.filter.type !== 'archive' && here.filter.type !== 'favorites';
      navigate({ view: 'list', filter: stay ? here.filter : ALL, itemId: copy.id }, { replace: true, force: true });
      toast.show({ id: 'save', message: t.duplicated, tone: 'success' });
    }, fail);
  };
  /** Stops warning about one thing on one login (kept on the item, so it holds on every device). */
  const ignoreWarning = (item: LoginItem, check: HealthCheckId) => {
    const set = (id: string, on: boolean) => {
      const cur = store.get(id);
      if (!cur || !isLogin(cur.data)) return Promise.resolve(null);
      const ids = healthIgnores(cur.data).filter((c) => c !== check);
      return store.save(id, withExtras(cur.data, { healthIgnore: on ? [...ids, check] : ids }), cur.revision);
    };
    set(item.id, true).then(() => toast.show({ id: 'health', message: t.healthIgnored, duration: 8000, action: { label: t.undo, onClick: () => void set(item.id, false).catch(fail) } }), fail);
  };
  const ignoredLogins = useMemo(() => items.filter((i) => !i.deletedAt && isLogin(i.data) && healthIgnores(i.data).length > 0), [items]);
  const restoreIgnored = async () => {
    try {
      for (const i of ignoredLogins) await store.save(i.id, withExtras(i.data, { healthIgnore: [] }), i.revision);
      toast.show({ id: 'health', message: t.healthRestored, tone: 'success' });
    } catch (e) {
      fail(e);
    }
  };
  const openTag = (tag: string) => void go({ view: 'list', filter: { type: 'tag', tag }, itemId: null });

  // --- Guided tour ---------------------------------------------------------
  const [tourOpen, setTourOpen] = useState(false);
  // It starts by itself once, for a person who has not seen it: after unlocking (never over the
  // setup, recovery-key or lock screens, which are not this component) and with no form, dialog or
  // menu open. On a screen without the list (a deep link to Settings, say) the list step is left out.
  useEffect(() => {
    if (tourSeen(store.items())) return;
    const id = setTimeout(() => {
      if (!editingRef.current && pageIsClear()) setTourOpen(true);
    }, TOUR_START_DELAY_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Skip, Done and Esc all count as seen; it is remembered in the vault, so on every device. */
  const endTour = () => {
    setTourOpen(false);
    saveTourSeen(store).catch((e) => {
      if (e instanceof ApiError && e.status === 401) s.expire(); // otherwise it is simply offered again next time
    });
  };
  /** Replays the tour from wherever it was asked for: it runs over the list, so go there first. */
  const startTour = async () => {
    setNavOpen(false);
    if (!(await go(HOME))) return;
    setQuery('');
    // Let the menu or drawer that asked for it close and the list render before measuring targets.
    setTimeout(() => pageIsClear() && setTourOpen(true), 250);
  };
  const tour = useMemo(() => ({ steps: tourSteps(t), labels: tourLabels(t) }), [t]);

  /** Moves the selection through the visible list (arrow keys, Home/End). */
  function move(where: 'next' | 'prev' | 'first' | 'last') {
    if (route.view !== 'list' || activeEditing || entries.length === 0) return false;
    const at = entries.findIndex((e) => e.item.id === itemId);
    const last = entries.length - 1;
    const to = where === 'first' ? 0 : where === 'last' ? last : where === 'next' ? Math.min(at + 1, last) : at < 0 ? last : Math.max(at - 1, 0);
    const id = entries[to]!.item.id;
    if (to !== at) select(id, { focus: true });
    else document.querySelector<HTMLElement>(`[data-entry-id="${CSS.escape(id)}"]`)?.focus(); // already there: just take focus
    return true;
  }

  // --- Keyboard ------------------------------------------------------------
  const onShortcut = (action: ShortcutAction): boolean => {
    switch (action) {
      case 'quickFind':
        setQuickOpen(true);
        return true;
      case 'search':
        searchRef.current?.focus();
        searchRef.current?.select();
        return true;
      case 'new':
        void startNew();
        return true;
      case 'help':
        setHelpOpen(true);
        return true;
      case 'edit':
        if (!selected || selected.deletedAt || activeEditing) return false;
        void startEdit(selected.id);
        return true;
      case 'copyPassword':
      case 'copyUsername': {
        if (!selected || !isLogin(selected.data)) return false;
        const value = action === 'copyPassword' ? selected.data.password : selected.data.username;
        if (value) void copy(value, { secret: action === 'copyPassword' });
        return true;
      }
      default:
        return move(action);
    }
  };
  const shortcutRef = useRef(onShortcut);
  shortcutRef.current = onShortcut;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const action = resolveShortcut(e, keyContext(e));
      if (action && shortcutRef.current(action)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function onSearchKey(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      if (move(itemId && entries.some((x) => x.item.id === itemId) ? 'next' : 'first')) e.preventDefault();
    } else if (e.key === 'Enter') {
      if (entries[0] && route.view === 'list') select(entries[0].item.id);
    } else if (e.key === 'Escape') {
      if (query) setQuery('');
      else e.currentTarget.blur();
    }
  }

  const onSearch = (value: string) => {
    setQuery(value);
    // Searching from Settings, Health or Sites shows results in the list.
    if (value && route.view !== 'list') void go(HOME);
  };

  // --- Layout --------------------------------------------------------------
  const openRoute = (r: Route) => {
    setNavOpen(false);
    void go(r);
  };
  const sidebar = (
    <Sidebar
      route={route}
      onNavigate={openRoute}
      categories={cats}
      tags={tags}
      siteCount={sites.length}
      authCount={authAll.length}
      counts={counts}
      onManageCategories={() => setManageOpen(true)}
      onGenerator={() => {
        setNavOpen(false);
        setGenOpen(true);
      }}
      onSync={syncNow}
      onShortcuts={() => {
        setNavOpen(false);
        setHelpOpen(true);
      }}
      onTour={() => void startTour()}
    />
  );

  const title = (() => {
    switch (filter.type) {
      case 'all':
        return t.all;
      case 'favorites':
        return t.favorites;
      case 'trash':
        return t.trash;
      case 'archive':
        return t.archive;
      case 'tag':
        return filter.tag;
      case 'site':
        return filter.domain;
      case 'category':
        return cats.find((c) => c.id === filter.id)?.name ?? t.uncategorized;
      default:
        return KINDS[kindOfFilter(filter)!].label(t);
    }
  })();
  const vaultEmpty = counts.all === 0 && counts.archive === 0 && filter.type === 'all' && !query.trim();
  const showDetail = activeEditing !== null || selected !== null;
  const firstRun = <FirstRun onAdd={() => void startNew('login')} onImport={() => void go({ view: 'settings', section: 'import' })} />;

  return (
    <div className="flex h-full">
      <aside className="hidden w-60 shrink-0 border-r bg-surface-sunken md:block">{sidebar}</aside>
      <Drawer open={navOpen} onOpenChange={setNavOpen} title={t.categories} closeLabel={t.close} className="bg-surface-sunken">
        {sidebar}
      </Drawer>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-surface-raised px-3 sm:px-4">
          <IconButton label={t.categories} data-tour="nav-toggle" className="md:hidden" onClick={() => setNavOpen(true)}>
            <MenuIcon size={18} />
          </IconButton>
          <SearchInput ref={searchRef} value={query} onValueChange={onSearch} onKeyDown={onSearchKey} placeholder={t.search} aria-label={t.search} shortcut="/" clearLabel={t.clearSearch} data-tour="search" className="max-w-xl min-w-0 flex-1" />
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <div className="flex" data-tour="add">
              <Tooltip label={t.shortcutNew} shortcut={shortcutKeys('new')}>
                <Button size="sm" aria-label={t.newItem} onClick={() => void startNew()} className="rounded-r-none pr-2.5">
                  <Plus size={15} /> <span className="hidden sm:inline">{t.newItem}</span>
                </Button>
              </Tooltip>
              <Menu
                trigger={
                  <Tooltip label={t.newItemKind}>
                    <Button size="sm" aria-label={t.newItemKind} className="rounded-l-none border-l border-on-primary/25 px-1.5">
                      <ChevronDown size={15} />
                    </Button>
                  </Tooltip>
                }
              >
                {KIND_ORDER.map((k) => {
                  const Icon = KINDS[k].icon;
                  return (
                    <MenuItem key={k} icon={<Icon size={15} />} onSelect={() => void startNew(k)}>
                      {KINDS[k].newLabel(t)}
                    </MenuItem>
                  );
                })}
                <MenuSeparator />
                <MenuItem icon={<WandSparkles size={15} />} onSelect={() => setGenOpen(true)}>
                  {t.generator}
                </MenuItem>
              </Menu>
            </div>
            <AccountMenu
              align="end"
              onSync={syncNow}
              onShortcuts={() => setHelpOpen(true)}
              onSettings={() => void go({ view: 'settings', section: null })}
              onGuide={() => void go({ view: 'guide', section: null })}
              onTour={() => void startTour()}
              trigger={
                <IconButton label={t.moreActions} data-tour="account" className="md:hidden">
                  <CircleUserRound size={19} />
                </IconButton>
              }
            />
          </div>
        </header>

        {errors.length > 0 && (
          <div className="border-b px-4 py-2">
            <Alert tone="warning">{`${errors.length} ${t.corruptItems}`}</Alert>
          </div>
        )}

        <div className="flex min-h-0 flex-1">
          {route.view === 'settings' ? (
            <main className="relative min-w-0 flex-1 overflow-y-auto">
              <SettingsView store={store} section={route.section} onSection={(section) => navigate({ view: 'settings', section }, { replace: true, force: true })} onBack={() => void go(HOME)} />
            </main>
          ) : route.view === 'guide' ? (
            <main className="relative min-w-0 flex-1 overflow-y-auto">
              <GuideView
                section={route.section}
                onSection={(section) => navigate({ view: 'guide', section }, { force: true })}
                onBack={() => void go(HOME)}
                actions={{ go: (r) => void go(r), startTour: () => void startTour(), quickFind: () => setQuickOpen(true), generator: () => setGenOpen(true), sync: syncNow }}
              />
            </main>
          ) : route.view === 'sites' ? (
            <main className="relative min-w-0 flex-1 overflow-y-auto">
              <SitesView sites={sites} onOpen={(domain) => void go({ view: 'list', filter: { type: 'site', domain }, itemId: null })} />
            </main>
          ) : route.view === 'authenticator' ? (
            <main className="relative min-w-0 flex-1 overflow-y-auto">
              <AuthenticatorView
                entries={authShown}
                query={authQuery}
                onQuery={setAuthQuery}
                total={authAll.length}
                onCopy={(code) => void copy(code, { secret: true })}
                onOpen={(id) => void go({ view: 'list', filter: ALL, itemId: id })}
                onAdd={() => void startNew('login', { totpOnly: true })}
              />
            </main>
          ) : route.view === 'health' ? (
            <main className="relative min-w-0 flex-1 overflow-y-auto">
              <HealthView
                report={health}
                breach={breach}
                ignoredCount={health?.ignored ?? 0}
                onRestoreIgnored={() => void restoreIgnored()}
                onOpen={(id) => void go({ view: 'list', filter: ALL, itemId: id })}
                onEdit={(id) => void startEdit(id)}
                onTrash={trash}
                onIgnore={ignoreWarning}
              />
            </main>
          ) : (
            <>
              <ListPane
                className={cx('w-full md:w-80 md:shrink-0 md:border-r lg:w-88', showDetail && 'hidden md:flex')}
                regionLabel={t.all}
                title={title}
                lead={
                  filter.type === 'site' ? (
                    <IconButton label={t.sites} className="-ml-2" onClick={() => void go({ view: 'sites' })}>
                      <ChevronLeft size={17} />
                    </IconButton>
                  ) : undefined
                }
                entries={entries}
                query={query}
                selectedId={itemId}
                sort={sort}
                density={density}
                onSelect={(id) => select(id)}
                empty={
                  vaultEmpty ? (
                    <>
                      <div className="h-full md:hidden">{firstRun}</div>
                      <div className="hidden md:block">
                        <EmptyList filter={filter} query={query} onClearSearch={() => setQuery('')} />
                      </div>
                    </>
                  ) : (
                    <EmptyList filter={filter} query={query} onAdd={() => void startNew()} onClearSearch={() => setQuery('')} />
                  )
                }
              />
              <main className={cx('min-w-0 flex-1 bg-surface', !showDetail && 'hidden md:block')}>
                {activeEditing ? (
                  <ItemForm
                    key={activeEditing.nonce}
                    kind={activeEditing.kind}
                    isNew={activeEditing.id === null}
                    totpOnly={activeEditing.totpOnly}
                    initial={activeEditing.draft}
                    categories={cats}
                    knownTags={tags.map((x) => x.tag)}
                    store={store}
                    onSave={save}
                    onCancel={() => void cancelEdit()}
                    onDirtyChange={(d) => {
                      dirty.current = d;
                    }}
                  />
                ) : selected ? (
                  <ItemView
                    key={selected.id}
                    item={selected}
                    categories={cats}
                    onBack={() => deselect(selected.id)}
                    onEdit={() => void startEdit(selected.id)}
                    onTrash={trash}
                    onRestore={(id) => void restore(id)}
                    onPurge={(id) => void purge(id)}
                    onToggleFavorite={() => toggleFavorite(selected)}
                    onDuplicate={() => duplicate(selected)}
                    onArchive={(a) => setArchived(selected, a)}
                    onOpenTag={openTag}
                    notices={
                      isLogin(selected.data) && health?.byItem.has(selected.id) ? (
                        <HealthNotices checks={health.byItem.get(selected.id)!} breachCount={breach.hits.get(selected.id) ?? 0} onIgnore={(c) => ignoreWarning(selected as LoginItem, c)} />
                      ) : undefined
                    }
                  />
                ) : vaultEmpty ? (
                  firstRun
                ) : (
                  <NoSelection />
                )}
              </main>
            </>
          )}
        </div>
      </div>

      <GeneratorDialog open={genOpen} onOpenChange={setGenOpen} store={store} />
      <CategoryManager open={manageOpen} onOpenChange={setManageOpen} store={store} categories={cats} />
      <ShortcutsDialog
        open={helpOpen}
        onOpenChange={setHelpOpen}
        onGuide={() => {
          setHelpOpen(false);
          void go({ view: 'guide', section: 'shortcuts' });
        }}
      />
      <QuickFind
        open={quickOpen}
        onOpenChange={setQuickOpen}
        items={items}
        onOpenItem={(id) => void go({ view: 'list', filter: ALL, itemId: id })}
        onEditItem={(id) => void startEdit(id)}
        onNew={(k) => void startNew(k)}
        onGenerator={() => setGenOpen(true)}
        onSync={syncNow}
        onHealth={() => void go({ view: 'health' })}
        onSettings={() => void go({ view: 'settings', section: null })}
        onShortcuts={() => setHelpOpen(true)}
        onLock={s.lock}
        onGuide={() => void go({ view: 'guide', section: null })}
      />
      <Tour open={tourOpen} steps={tour.steps} labels={tour.labels} onClose={endTour} />
      {confirmDialog}
    </div>
  );
}
