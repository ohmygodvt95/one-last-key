import { ApiError, type LoginData, type NoteData, type ProfileData, emptyLogin, emptyNote, emptyProfile, isLogin, withPasswordChange } from '@my-password/core';
import { DropdownMenu } from 'radix-ui';
import { ChevronLeft, EllipsisVertical, Lock, LogOut, Menu, Plus, RefreshCw, Search, WandSparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Preferences } from '../components/Preferences';
import { Alert, Button, IconButton, cx } from '../components/ui';
import { getLang, setLang, useT } from '../i18n';
import { setTheme } from '../theme';
import { GeneratorDialog } from '../generator/GeneratorDialog';
import { useSession } from '../session';
import { SettingsView } from '../settings/SettingsView';
import { HealthView } from '../vault/HealthView';
import { CategoryManager } from '../vault/CategoryManager';
import { type DetailMode, ItemDetail } from '../vault/ItemDetail';
import { ItemList } from '../vault/ItemList';
import { Sidebar } from '../vault/Sidebar';
import { SitesView } from '../vault/SitesView';
import { type Filter, type LoginItem, applyFilter, categories as listCategories, noteItems, profileItems, siteGroups } from '../vault/filters';
import { NoteDetail, NoteList } from '../vault/Notes';
import { ProfileDetail, ProfileList } from '../vault/Profiles';
import { useVault } from '../vault/useVault';

export function VaultScreen() {
  const s = useSession();
  return s.store ? <Vault key={s.account?.id} /> : null;
}

function Vault() {
  const t = useT();
  const s = useSession();
  const store = s.store!;
  const { items, errors, sync, syncing, syncError } = useVault(store, s.expire);
  const [filter, setFilter] = useState<Filter>({ type: 'all' });
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; draft: LoginData; baseRevision: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [genOpen, setGenOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<'vault' | 'settings' | 'health' | 'sites'>('vault');
  const [profileEdit, setProfileEdit] = useState<{ id: string | null; draft: ProfileData } | null>(null);
  const [noteEdit, setNoteEdit] = useState<{ id: string | null; draft: NoteData } | null>(null);

  const cats = useMemo(() => listCategories(items), [items]);
  const sites = useMemo(() => siteGroups(items), [items]);
  const visible = useMemo(() => applyFilter(items, filter, query), [items, filter, query]);
  const counts = useMemo(() => {
    const live = applyFilter(items, { type: 'all' }, '');
    const byCategory = new Map<string, number>();
    for (const i of live) if (i.data.categoryId) byCategory.set(i.data.categoryId, (byCategory.get(i.data.categoryId) ?? 0) + 1);
    return {
      all: live.length,
      favorites: live.filter((i) => i.data.favorite).length,
      trash: applyFilter(items, { type: 'trash' }, '').length + profileItems(items, true).length + noteItems(items, '', true).length,
      profiles: profileItems(items).length,
      notes: noteItems(items, '').length,
      uncategorized: applyFilter(items, { type: 'category', id: null }, '').length,
      byCategory,
    };
  }, [items]);

  // If the filter's category disappears (deleted elsewhere), fall back to All.
  useEffect(() => {
    if (filter.type === 'category' && filter.id && !cats.some((c) => c.id === filter.id)) setFilter({ type: 'all' });
  }, [cats, filter]);

  const selected = items.find((i): i is LoginItem => i.id === selectedId && isLogin(i.data)) ?? null;
  const mode: DetailMode | null = editing
    ? { kind: 'edit', item: editing.id ? selected : null, draft: editing.draft }
    : selected
      ? { kind: 'view', item: selected }
      : null;

  const act = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await fn();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return s.expire();
      setActionError(e instanceof ApiError ? `${e.code}` : e instanceof Error ? e.message : String(e));
    }
  };

  const profileMode = filter.type === 'profiles' || filter.type === 'trash';
  const profiles = useMemo(() => (filter.type === 'profiles' ? profileItems(items) : filter.type === 'trash' ? profileItems(items, true) : []), [items, filter]);
  const selectedProfile = profiles.find((p) => p.id === selectedId) ?? null;
  const noteMode = filter.type === 'notes' || filter.type === 'trash';
  const notes = useMemo(() => (filter.type === 'notes' ? noteItems(items, query) : filter.type === 'trash' ? noteItems(items, query, true) : []), [items, filter, query]);
  const selectedNote = notes.find((n) => n.id === selectedId) ?? null;

  async function saveNote(id: string | null, d: NoteData, baseRevision?: number) {
    let saved;
    try {
      saved = await store.save(id, d, baseRevision);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return s.expire();
      throw e;
    }
    setNotice(id && saved.id !== id ? t.conflictSaved : null);
    setSelectedId(saved.id);
    setNoteEdit(null);
  }

  async function saveProfile(id: string | null, d: ProfileData, baseRevision?: number) {
    let saved;
    try {
      saved = await store.save(id, d, baseRevision);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return s.expire();
      throw e;
    }
    setNotice(id && saved.id !== id ? t.conflictSaved : null);
    setSelectedId(saved.id);
    setProfileEdit(null);
  }

  function startNew() {
    setView('vault');
    setNotice(null);
    if (filter.type === 'profiles') {
      setSelectedId(null);
      setEditing(null);
      setProfileEdit({ id: null, draft: emptyProfile() });
      return;
    }
    if (filter.type === 'notes') {
      setSelectedId(null);
      setEditing(null);
      setNoteEdit({ id: null, draft: emptyNote() });
      return;
    }
    const draft = emptyLogin();
    if (filter.type === 'category' && filter.id) draft.categoryId = filter.id;
    if (filter.type === 'favorites') draft.favorite = true;
    setNotice(null);
    setSelectedId(null);
    setEditing({ id: null, draft, baseRevision: 0 });
  }

  const startNewRef = useRef(startNew);
  startNewRef.current = startNew;

  async function save(id: string | null, d: LoginData, baseRevision?: number) {
    let saved;
    const prev = id ? store.get(id)?.data : undefined;
    // Keep the replaced password in the item's history.
    const data = withPasswordChange(prev && isLogin(prev) ? prev : undefined, d);
    try {
      saved = await store.save(id, data, baseRevision);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return s.expire();
      throw e;
    }
    if (id && saved.id !== id) setNotice(t.conflictSaved);
    else setNotice(null);
    setSelectedId(saved.id);
    setEditing(null);
  }

  // Keyboard shortcuts: "/" search, "n" new item (not while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.closest('[role="dialog"]'))) return;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'n') {
        e.preventDefault();
        startNewRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pickFilter = (f: Filter) => {
    setView('vault');
    setProfileEdit(null);
    setNoteEdit(null);
    setFilter(f);
    setSelectedId(null);
    setEditing(null);
    setNavOpen(false);
  };

  const sidebar = (
    <Sidebar
      filter={filter}
      onFilter={pickFilter}
      categories={cats}
      siteCount={sites.length}
      sitesActive={view === 'sites' || (view === 'vault' && filter.type === 'site')}
      onOpenSites={() => {
        setView('sites');
        setNavOpen(false);
      }}
      counts={counts}
      onManageCategories={() => setManageOpen(true)}
      settingsActive={view === 'settings'}
      healthActive={view === 'health'}
      onOpenHealth={() => {
        setView('health');
        setNavOpen(false);
      }}
      onOpenSettings={() => {
        setView('settings');
        setNavOpen(false);
      }}
    />
  );
  const profileShown = profileMode && (profileEdit !== null || !!selectedProfile);
  const noteShown = noteMode && (noteEdit !== null || !!selectedNote);
  const showDetail = mode !== null || profileShown || noteShown;

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-zinc-200 bg-white px-3 sm:px-4 dark:border-zinc-800 dark:bg-zinc-900">
        <IconButton label={t.categories} className="md:hidden" onClick={() => setNavOpen(true)}>
          <Menu size={18} />
        </IconButton>
        <div className="hidden w-52 shrink-0 items-center gap-2 font-semibold md:flex">
          <img src="/favicon.svg" alt="" className="size-6" />
          {t.appName}
        </div>
        <div className="relative max-w-xl min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.search}
            aria-label={t.search}
            className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 pr-3 pl-9 text-sm focus:border-accent-500 focus:bg-white focus:ring-2 focus:ring-accent-500/30 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:focus:bg-zinc-900"
          />
        </div>
        <Button size="sm" onClick={startNew} className="shrink-0">
          <Plus size={15} /> <span className="hidden sm:inline">{t.newItem}</span>
        </Button>
        <div className="ml-auto flex items-center sm:hidden">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <IconButton label={t.moreActions}>
                <EllipsisVertical size={17} />
              </IconButton>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-48 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
                {(
                  [
                    [t.generator, () => setGenOpen(true)],
                    [syncing ? t.syncing : t.sync, () => void sync()],
                    [getLang() === 'vi' ? 'English' : 'Tiếng Việt', () => setLang(getLang() === 'vi' ? 'en' : 'vi')],
                    [t.themeLight, () => setTheme('light')],
                    [t.themeDark, () => setTheme('dark')],
                    [t.lock, () => s.lock()],
                    [t.signOut, () => void s.signOut()],
                  ] as const
                ).map(([label, onSelect]) => (
                  <DropdownMenu.Item key={label} onSelect={onSelect} className="cursor-default rounded-md px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-zinc-100 dark:data-[highlighted]:bg-zinc-800">
                    {label}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
        <div className="ml-auto hidden items-center sm:flex">
          <IconButton label={t.generator} onClick={() => setGenOpen(true)}>
            <WandSparkles size={16} />
          </IconButton>
          <IconButton label={syncing ? t.syncing : t.sync} onClick={() => void sync()} disabled={syncing}>
            <RefreshCw size={16} className={cx(syncing && 'animate-spin')} />
          </IconButton>
          <Preferences />
          <IconButton label={t.lock} onClick={s.lock}>
            <Lock size={16} />
          </IconButton>
          <IconButton label={`${t.signOut} (${s.account?.email ?? ''})`} onClick={() => void s.signOut()}>
            <LogOut size={16} />
          </IconButton>
        </div>
      </header>

      {(syncError || actionError || errors.length > 0) && (
        <div className="space-y-1 border-b border-zinc-200 px-4 py-2 dark:border-zinc-800">
          {syncError && <Alert>{`${t.syncFailed}: ${syncError}`}</Alert>}
          {actionError && <Alert>{actionError}</Alert>}
          {errors.length > 0 && <Alert tone="warning">{`${errors.length} ${t.corruptItems}`}</Alert>}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-60 shrink-0 overflow-y-auto border-r border-zinc-200 bg-white md:block dark:border-zinc-800 dark:bg-zinc-900">{sidebar}</aside>
        {navOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <div className="absolute inset-0 bg-zinc-950/40" onClick={() => setNavOpen(false)} />
            <aside className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-white shadow-xl dark:bg-zinc-900">
              <div className="flex justify-end p-2">
                <IconButton label={t.close} onClick={() => setNavOpen(false)}>
                  <X size={16} />
                </IconButton>
              </div>
              {sidebar}
            </aside>
          </div>
        )}
        {view === 'settings' ? (
          <main className="min-w-0 flex-1 overflow-y-auto">
            <SettingsView store={store} onBack={() => setView('vault')} />
          </main>
        ) : view === 'sites' ? (
          <main className="min-w-0 flex-1 overflow-y-auto">
            <SitesView sites={sites} onOpen={(domain) => pickFilter({ type: 'site', domain })} />
          </main>
        ) : view === 'health' ? (
          <main className="min-w-0 flex-1 overflow-y-auto">
            <HealthView
              items={items}
              onOpen={(id) => {
                setView('vault');
                setFilter({ type: 'all' });
                setProfileEdit(null);
                setEditing(null);
                setSelectedId(id);
              }}
            />
          </main>
        ) : (
          <>
        <section
          aria-label={t.all}
          className={cx('min-w-0 flex-1 overflow-y-auto border-r border-zinc-200 bg-white md:max-w-sm dark:border-zinc-800 dark:bg-zinc-900', showDetail && 'hidden md:block')}
        >
          {filter.type === 'site' && (
            <div className="flex items-center gap-1 border-b border-zinc-100 px-2 py-1.5 text-sm dark:border-zinc-800/80">
              <button onClick={() => setView('sites')} className="flex items-center gap-1 rounded-md px-2 py-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100">
                <ChevronLeft size={15} />
                {t.sites}
              </button>
              <span className="min-w-0 truncate font-medium">{filter.domain}</span>
            </div>
          )}
          {filter.type !== 'profiles' && filter.type !== 'notes' && (
            <ItemList
              items={visible}
              selectedId={selectedId}
              onSelect={(id) => {
                setSelectedId(id);
                setEditing(null);
                setProfileEdit(null);
                setNotice(null);
              }}
              emptyText={query ? t.noResults : filter.type === 'trash' && (profiles.length || notes.length) ? '' : t.empty}
            />
          )}
          {noteMode && (filter.type === 'notes' || notes.length > 0) && (
            <NoteList
              items={notes}
              selectedId={selectedId}
              onSelect={(id) => {
                setSelectedId(id);
                setEditing(null);
                setProfileEdit(null);
                setNoteEdit(null);
                setNotice(null);
              }}
              emptyText={query ? t.noResults : t.noNotes}
            />
          )}
          {profileMode && (filter.type === 'profiles' || profiles.length > 0) && (
            <ProfileList
              items={profiles}
              selectedId={selectedId}
              onSelect={(id) => {
                setSelectedId(id);
                setEditing(null);
                setProfileEdit(null);
                setNotice(null);
              }}
              emptyText={t.noProfiles}
            />
          )}
        </section>
        <section className={cx('min-w-0 flex-1 overflow-y-auto', !showDetail && 'hidden md:block')}>
          {noteShown ? (
            <NoteDetail
              item={noteEdit ? (noteEdit.id ? selectedNote : null) : selectedNote}
              draft={noteEdit?.draft ?? null}
              categories={cats}
              onEdit={() => selectedNote && setNoteEdit({ id: selectedNote.id, draft: selectedNote.data })}
              onCancel={() => setNoteEdit(null)}
              onBack={() => {
                setSelectedId(null);
                setNoteEdit(null);
              }}
              onSave={saveNote}
              onTrash={(id) => void act(() => store.remove(id))}
              onRestore={(id) => void act(() => store.restore(id))}
              onPurge={(id) => void act(async () => {
                await store.purge(id);
                setSelectedId(null);
              })}
            />
          ) : profileShown ? (
            <ProfileDetail
              item={profileEdit ? (profileEdit.id ? selectedProfile : null) : selectedProfile}
              draft={profileEdit?.draft ?? null}
              categories={cats}
              onEdit={() => selectedProfile && setProfileEdit({ id: selectedProfile.id, draft: selectedProfile.data })}
              onCancel={() => setProfileEdit(null)}
              onBack={() => {
                setSelectedId(null);
                setProfileEdit(null);
              }}
              onSave={saveProfile}
              onTrash={(id) => void act(() => store.remove(id))}
              onRestore={(id) => void act(() => store.restore(id))}
              onPurge={(id) => void act(async () => {
                await store.purge(id);
                setSelectedId(null);
              })}
            />
          ) : mode ? (
            <ItemDetail
              mode={mode}
              categories={cats}
              store={store}
              notice={notice && <Alert tone="info">{notice}</Alert>}
              onBack={() => {
                setSelectedId(null);
                setEditing(null);
              }}
              onEdit={() => selected && setEditing({ id: selected.id, draft: selected.data, baseRevision: selected.revision })}
              onCancel={() => setEditing(null)}
              onSave={(id, d, base) => save(id, d, base ?? (editing && editing.id === id ? editing.baseRevision : undefined))}
              onTrash={(id) => void act(() => store.remove(id))}
              onRestore={(id) => void act(() => store.restore(id))}
              onPurge={(id) => void act(async () => {
                await store.purge(id);
                setSelectedId(null);
              })}
            />
          ) : (
            <p className="hidden p-10 text-center text-sm text-zinc-500 md:block">{t.selectItem}</p>
          )}
        </section>
          </>
        )}
      </div>
      <GeneratorDialog open={genOpen} onOpenChange={setGenOpen} store={store} />
      <CategoryManager open={manageOpen} onOpenChange={setManageOpen} store={store} categories={cats} />
    </div>
  );
}
