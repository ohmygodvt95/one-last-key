import { registrableDomain } from '@my-password/core';
import { Alert, Button, Field, IconButton, Input, ItemAvatar, LogoTile, PasswordInput, cx } from '@my-password/ui';
import { ChevronLeft, ChevronRight, ExternalLink, FolderClosed, Globe, History, KeyRound, LayoutGrid, Lock, LogOut, MousePointerClick, Pencil, Plus, RefreshCw, Search, Star, Timer, TriangleAlert, User, WandSparkles, X } from 'lucide-react';
import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { errorText, t } from '../i18n';
import { type ItemSummary, type ListResult, type LoginForm, type StateInfo, rpc } from '../shared/messages';
import { type AutoConnect, DEFAULT_SERVER_URL, serverScreenInitial, serverStep } from './defaultServer';
import { Generator } from './Generator';

function Shell({ children, header, toolbar, tall }: { children: ReactNode; header?: ReactNode; toolbar?: ReactNode; tall?: boolean }) {
  return (
    <div className={cx('flex w-[360px] flex-col', tall ? 'h-[540px]' : 'min-h-[420px]')}>
      <header className="flex items-center gap-2 border-b border-border px-3 py-2.5">
        <LogoTile size={20} />
        <span className="font-semibold">{t.appName}</span>
        <div className="ml-auto flex items-center">{header}</div>
      </header>
      {toolbar && <div className="px-3 pt-3">{toolbar}</div>}
      <main className={cx('flex-1 p-3', tall && 'min-h-0 overflow-y-auto')}>{children}</main>
    </div>
  );
}

export function App() {
  const [state, setState] = useState<StateInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      setState(await rpc<StateInfo>({ type: 'state' }));
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);

  // First run: connect to the build's default server without asking (see defaultServer.ts).
  const [auto, setAuto] = useState<AutoConnect>('idle');
  const [autoError, setAutoError] = useState<string | null>(null);
  const step = state ? serverStep(state, DEFAULT_SERVER_URL, auto) : null;
  useEffect(() => {
    if (step !== 'connect' || auto !== 'idle') return;
    setAuto('connecting');
    rpc<StateInfo>({ type: 'setServer', url: DEFAULT_SERVER_URL }).then(
      (next) => {
        setState(next);
        setAuto('idle');
      },
      (e) => {
        setAutoError(errorText(e));
        setAuto('failed');
      },
    );
  }, [step, auto]);

  if (!state || step === 'connect') return <Shell>{error ? <Alert>{error}</Alert> : <p className="p-4 text-sm text-fg-subtle">{t.loading}</p>}</Shell>;
  switch (state.status) {
    case 'noServer':
      return <ServerScreen onDone={setState} initial={serverScreenInitial(state, DEFAULT_SERVER_URL)} initialError={auto === 'failed' ? autoError : null} />;
    case 'signedOut':
      return <SignInScreen state={state} onChangeServer={() => setState({ ...state, status: 'noServer' })} />;
    case 'needsSetup':
      return (
        <Shell header={<SignOutButton onDone={setState} />}>
          <div className="space-y-3 text-sm">
            <p>{t.needsSetupBody}</p>
            {state.webUrl && (
              <Button className="w-full" onClick={() => void chrome.tabs.create({ url: state.webUrl! })}>
                <ExternalLink size={15} /> {t.openWebVault}
              </Button>
            )}
          </div>
        </Shell>
      );
    case 'locked':
      return <UnlockScreen state={state} onDone={refresh} />;
    case 'unlocked':
      return <VaultScreen state={state} onLocked={refresh} />;
  }
}

function SignOutButton({ onDone }: { onDone: (s: StateInfo) => void }) {
  return (
    <IconButton label={t.signOut} onClick={async () => onDone(await rpc<StateInfo>({ type: 'signOut' }))}>
      <LogOut size={16} />
    </IconButton>
  );
}

function ServerScreen({ onDone, initial, initialError = null }: { onDone: (s: StateInfo) => void; initial: string; initialError?: string | null }) {
  const [url, setUrl] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await rpc<StateInfo>({ type: 'setServer', url }));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  return (
    <Shell>
      <form onSubmit={submit} className="space-y-3">
        <h1 className="text-base font-semibold">{t.serverTitle}</h1>
        <p className="text-sm text-fg-muted">{t.serverBody}</p>
        <Field label={t.serverUrl}>{(id) => <Input id={id} autoFocus placeholder="https://onelastkey.com" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} />}</Field>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" className="w-full" disabled={busy || !url.trim()}>
          {busy ? t.connecting : t.connect}
        </Button>
      </form>
    </Shell>
  );
}

function SignInScreen({ state, onChangeServer }: { state: StateInfo; onChangeServer: () => void }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell>
      <div className="space-y-3">
        <p className="text-sm text-fg-muted">{t.signInBody}</p>
        <p className="truncate text-xs text-fg-subtle">{state.serverUrl}</p>
        {error && <Alert>{error}</Alert>}
        <Button
          className="w-full"
          onClick={async () => {
            try {
              await rpc({ type: 'signIn' });
              window.close();
            } catch (e) {
              setError(errorText(e));
            }
          }}
        >
          {t.signIn}
        </Button>
        <button className="w-full text-center text-sm text-accent-text hover:underline" onClick={onChangeServer}>
          {t.changeServer}
        </button>
      </div>
    </Shell>
  );
}

function UnlockScreen({ state, onDone }: { state: StateInfo; onDone: () => void }) {
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await rpc({ type: 'unlock', password: pw });
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  return (
    <Shell header={<SignOutButton onDone={() => onDone()} />}>
      <form onSubmit={submit} className="space-y-3">
        <h1 className="text-base font-semibold">{t.unlockTitle}</h1>
        {state.email && <p className="truncate text-xs text-fg-subtle">{state.email}</p>}
        {state.offline && <Alert tone="warning">{t.offline}</Alert>}
        <Field label={t.masterPassword}>
          {(id) => <PasswordInput id={id} autoFocus autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} showLabel="Hiện" hideLabel="Ẩn" />}
        </Field>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" className="w-full" disabled={busy || !pw}>
          {busy ? t.unlocking : t.unlock}
        </Button>
      </form>
    </Shell>
  );
}

let clearTimer: ReturnType<typeof setTimeout> | null = null;
async function copy(text: string) {
  await navigator.clipboard.writeText(text);
  if (clearTimer) clearTimeout(clearTimer);
  // Cleared while the popup stays open; a closed popup cannot touch the clipboard.
  clearTimer = setTimeout(() => {
    void navigator.clipboard.readText().then(async (v) => { if (v === text) await navigator.clipboard.writeText(''); }).catch(() => {});
  }, 30_000);
}

function ItemRow({ item, index = 0, onCopied, onEdit, onFill, onError }: { item: ItemSummary; index?: number; onCopied: (what: string) => void; onEdit: (id: string) => void; onFill?: (id: string) => void; onError: (e: unknown) => void }) {
  return (
    <li className="mp-rise flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-surface-hover" style={{ animationDelay: `${Math.min(index, 12) * 22}ms` }} data-testid="popup-item">
      {/* A steady colour per site, so rows are recognisable at a glance. */}
      <ItemAvatar name={item.name || '?'} seed={registrableDomain(item.url) ?? item.name} size={32} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 truncate text-sm font-medium">
          <span className="truncate">{item.name}</span>
          {item.favorite && <Star size={11} className="shrink-0 fill-accent text-accent" aria-hidden />}
          {item.insecure && <TriangleAlert size={13} className="shrink-0 text-warning" aria-label={t.insecure} />}
        </div>
        <div className="truncate text-xs text-fg-subtle">{item.username || registrableDomain(item.url) || '—'}</div>
      </div>
      {onFill && (
        <IconButton label={`${t.fillPage}: ${item.name}`} onClick={() => onFill(item.id)}>
          <MousePointerClick size={15} />
        </IconButton>
      )}
      {item.username && (
        <IconButton label={`${t.copyUsername}: ${item.name}`} onClick={async () => (await copy(item.username), onCopied(t.copyUsername))}>
          <User size={15} />
        </IconButton>
      )}
      <IconButton
        label={`${t.copyPassword}: ${item.name}`}
        onClick={async () => {
          const { password } = await rpc<{ password: string }>({ type: 'reveal', id: item.id });
          await copy(password);
          onCopied(t.copyPassword);
        }}
      >
        <KeyRound size={15} />
      </IconButton>
      {item.hasTotp && (
        <IconButton
          label={`${t.copyTotp}: ${item.name}`}
          onClick={async () => {
            try {
              const { code } = await rpc<{ code: string }>({ type: 'totp', id: item.id });
              await copy(code);
              onCopied(t.copyTotp);
            } catch (e) {
              onError(e); // e.g. a stored 2FA key that is not valid
            }
          }}
        >
          <Timer size={15} />
        </IconButton>
      )}
      <IconButton label={`${t.editLogin}: ${item.name}`} onClick={() => onEdit(item.id)}>
        <Pencil size={14} />
      </IconButton>
    </li>
  );
}

type TabId = 'page' | 'favorites' | 'recent' | 'all' | 'generator';

/** Lowercase without Vietnamese or other diacritics, so "tai khoan" finds "Tài khoản". */
const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase();

/** A search icon that widens into a field when it is focused or holds text. */
function SearchBox({ value, onChange, onOpenChange }: { value: string; onChange: (v: string) => void; onOpenChange: (open: boolean) => void }) {
  const [focused, setFocused] = useState(false);
  const open = focused || value !== '';
  useEffect(() => onOpenChange(open), [open, onOpenChange]);
  return (
    <div className={cx('relative h-8 min-w-8 basis-0 transition-[flex-grow] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]', open ? 'grow' : 'grow-0')}>
      <Search size={14} className={cx('pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 transition-colors', open ? 'text-accent-text' : 'text-fg-subtle')} />
      <input
        type="search"
        aria-label={t.search}
        title={t.search}
        placeholder={open ? t.search : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.preventDefault(); // keep the popup open
          onChange('');
          e.currentTarget.blur();
        }}
        className={cx(
          'h-8 w-full rounded-full border text-sm outline-none transition-[background-color,border-color,box-shadow] duration-200 [&::-webkit-search-cancel-button]:hidden',
          open
            ? 'border-accent bg-surface-raised pr-8 pl-8 ring-2 ring-accent'
            : 'cursor-pointer border-transparent bg-transparent pl-8 hover:bg-surface-hover',
        )}
      />
      {value !== '' && (
        <button type="button" aria-label={t.closeSearch} onClick={() => onChange('')} className="mp-fade absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-fg-subtle hover:bg-surface-hover hover:text-fg">
          <X size={12} />
        </button>
      )}
    </div>
  );
}

function VaultScreen({ state, onLocked }: { state: StateInfo; onLocked: () => void }) {
  const [data, setData] = useState<ListResult | null>(null);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [offline, setOffline] = useState(state.offline);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<LoginForm | null>(null);
  const [picked, setPicked] = useState<TabId | null>(null);
  // In "All": undefined = the list of categories, null = uncategorized, otherwise a category id.
  const [category, setCategory] = useState<string | null | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      setData(await rpc<ListResult>({ type: 'list' }));
    } catch (e) {
      if ((e as { code?: string }).code === 'locked') return onLocked();
      setError(errorText(e));
    }
  }, [onLocked]);
  useEffect(() => void load(), [load]);

  const sync = async () => {
    setSyncing(true);
    try {
      setOffline((await rpc<{ offline: boolean }>({ type: 'sync' })).offline);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSyncing(false);
    }
  };

  // Until a tab is picked: the current page when it has logins, otherwise everything.
  const tab: TabId = picked ?? (data?.current.length ? 'page' : 'all');
  const pick = (id: TabId) => {
    setPicked(id);
    setQuery('');
    setCategory(undefined);
  };

  const view = useMemo(() => {
    if (!data) return null;
    const known = new Set(data.categories.map((c) => c.id));
    const inCategory = (id: string | null) => data.all.filter((i) => (id === null ? !i.categoryId || !known.has(i.categoryId) : i.categoryId === id));
    const groups = [...data.categories.map((c) => ({ id: c.id as string | null, name: c.name, count: inCategory(c.id).length })), { id: null, name: t.uncategorized, count: inCategory(null).length }].filter(
      (g) => g.count > 0,
    );
    const byId = new Map(data.all.map((i) => [i.id, i]));
    const base: Record<Exclude<TabId, 'generator'>, ItemSummary[]> = {
      page: data.current,
      favorites: data.all.filter((i) => i.favorite),
      recent: data.recent.map((id) => byId.get(id)).filter((i): i is ItemSummary => !!i),
      all: data.all,
    };
    // Categories only help when there is more than one group to choose from.
    const grouped = data.categories.length > 0 && groups.length > 1;
    return { base, groups, grouped, inCategory };
  }, [data]);

  const onCopied = (what: string) => {
    setToast(`${t.copied}: ${what}`);
    setTimeout(() => setToast(null), 1500);
    void load(); // "Recent" follows what was just used
  };
  const openEdit = async (id: string) => {
    try {
      setEditing(await rpc<LoginForm>({ type: 'getLogin', id }));
    } catch (e) {
      setError(errorText(e));
    }
  };
  const openAdd = (password = '') => {
    const origin = data?.pageUrl ? new URL(data.pageUrl).origin : '';
    setEditing({ id: null, name: data?.pageUrl ? (registrableDomain(data.pageUrl) ?? '') : '', url: origin, username: '', password });
  };

  if (editing) {
    return (
      <Shell>
        <div className="mp-rise">
          <EditLogin
            initial={editing}
            onCancel={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              await load();
            }}
          />
        </div>
      </Shell>
    );
  }

  const fill = async (id: string) => {
    try {
      await rpc({ type: 'fillTab', id });
      window.close();
    } catch (e) {
      setError(errorText(e));
    }
  };
  const rows = (items: ItemSummary[], canFill = false) => (
    <ul>
      {items.map((i, n) => (
        <ItemRow key={i.id} index={n} item={i} onCopied={onCopied} onEdit={(id) => void openEdit(id)} onFill={canFill ? (id) => void fill(id) : undefined} onError={(e) => setError(errorText(e))} />
      ))}
    </ul>
  );
  const empty = (text: string) => <p className="mp-fade px-2 py-6 text-center text-sm text-fg-subtle">{text}</p>;

  const domain = data?.pageUrl ? (registrableDomain(data.pageUrl) ?? '') : '';
  const tabs: [TabId, string, typeof Globe][] = [
    ['page', t.thisPage, Globe],
    ['favorites', t.favorites, Star],
    ['recent', t.recent, History],
    ['all', t.allItems, LayoutGrid],
    ['generator', t.tabGenerator, WandSparkles],
  ];

  let panel: ReactNode = null;
  if (tab === 'generator') {
    panel = (
      <Generator
        onCopy={async (password) => {
          await copy(password);
          setToast(`${t.copied}: ${t.password}`);
          setTimeout(() => setToast(null), 1500);
        }}
        onSave={openAdd}
      />
    );
  } else if (view) {
    const q = fold(query.trim());
    const matches = (i: ItemSummary) => [i.name, i.username, i.url].some((f) => fold(f).includes(q));
    const inGroup = tab === 'all' && view.grouped && category !== undefined;
    const group = inGroup ? view.groups.find((g) => g.id === category) : undefined;
    const scope = inGroup ? view.inCategory(category!) : view.base[tab];
    const title = tab === 'page' ? `${t.thisPage}${domain ? ` · ${domain}` : ''}` : inGroup ? (group?.name ?? t.uncategorized) : tabs.find(([id]) => id === tab)![1];

    let body: ReactNode;
    if (q) {
      // Matches in this tab first, then the rest of the vault so nothing is out of reach.
      const here = scope.filter(matches);
      const seen = new Set(here.map((i) => i.id));
      const elsewhere = data!.all.filter((i) => !seen.has(i.id) && matches(i));
      body = (
        <>
          {here.length > 0 && rows(here, tab === 'page')}
          {elsewhere.length > 0 && (
            <>
              {here.length > 0 && <h3 className="mt-2 px-2 pb-1 text-2xs font-semibold tracking-wide text-fg-subtle uppercase">{t.otherResults}</h3>}
              {rows(elsewhere)}
            </>
          )}
          {here.length + elsewhere.length === 0 && empty(t.noResults)}
        </>
      );
    } else if (tab === 'all' && view.grouped && category === undefined) {
      body = (
        <ul>
          {view.groups.map((g, n) => (
            <li key={g.id ?? ''} className="mp-rise" style={{ animationDelay: `${Math.min(n, 12) * 22}ms` }}>
              <button type="button" onClick={() => setCategory(g.id)} className="group flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-surface-hover" data-testid="popup-category">
                <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-lg', g.id === null ? 'bg-surface-sunken text-fg-subtle' : 'bg-accent-soft text-accent-text')}>
                  <FolderClosed size={15} />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{g.name}</span>
                <span className="text-xs text-fg-subtle tabular-nums">{g.count}</span>
                <ChevronRight size={14} className="text-fg-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-fg-muted" />
              </button>
            </li>
          ))}
        </ul>
      );
    } else if (scope.length === 0) {
      body = empty(tab === 'page' ? t.noMatches : tab === 'favorites' ? t.noFavorites : tab === 'recent' ? t.noRecent : t.noItems);
    } else {
      body = rows(scope, tab === 'page');
    }

    panel = (
      <section key={`${tab}:${category ?? ''}`} className="mp-rise">
        <div className="mb-1.5 flex h-8 items-center">
          <div className={cx('flex min-w-0 basis-0 items-center gap-1.5 overflow-hidden transition-[flex-grow,opacity] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]', searching ? 'grow-0 opacity-0' : 'grow opacity-100')}>
            {inGroup && (
              <button type="button" aria-label={t.back} title={t.back} onClick={() => setCategory(undefined)} className="-ml-1 flex size-7 shrink-0 items-center justify-center rounded-full text-fg-subtle hover:bg-surface-hover hover:text-fg">
                <ChevronLeft size={16} />
              </button>
            )}
            <h2 className={cx('truncate text-xs font-semibold tracking-wide whitespace-nowrap text-fg-subtle uppercase', !inGroup && 'pl-2')}>{title}</h2>
            {!inGroup && scope.length > 0 && <span className="shrink-0 rounded-full bg-surface-sunken px-1.5 text-2xs font-medium text-fg-subtle tabular-nums">{scope.length}</span>}
          </div>
          <SearchBox value={query} onChange={setQuery} onOpenChange={setSearching} />
        </div>
        {body}
      </section>
    );
  }

  return (
    <Shell
      tall
      header={
        <>
          <IconButton label={t.addLogin} onClick={() => openAdd()}>
            <Plus size={16} />
          </IconButton>
          <IconButton label={t.sync} onClick={() => void sync()} disabled={syncing}>
            <RefreshCw size={15} className={syncing ? 'animate-spin' : undefined} />
          </IconButton>
          {state.webUrl && (
            <IconButton label={t.openWebVault} onClick={() => void chrome.tabs.create({ url: state.webUrl! })}>
              <ExternalLink size={15} />
            </IconButton>
          )}
          <IconButton label={t.lock} onClick={async () => (await rpc({ type: 'lock' }), onLocked())}>
            <Lock size={15} />
          </IconButton>
          <SignOutButton onDone={() => onLocked()} />
        </>
      }
      toolbar={
        <div role="tablist" className="flex gap-1 rounded-xl bg-surface-sunken p-1">
          {tabs.map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={label}
                title={label}
                onClick={() => pick(id)}
                className={cx(
                  'flex h-8 min-w-9 items-center justify-center gap-1.5 overflow-hidden rounded-lg px-2 text-ui font-medium whitespace-nowrap transition-[flex-grow,background-color,color,box-shadow] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:!scale-100',
                  active ? 'grow bg-surface-raised text-accent-text shadow-raised' : 'grow-0 text-fg-subtle hover:text-fg',
                )}
              >
                <Icon size={15} className="shrink-0" />
                {active && <span className="mp-fade truncate">{label}</span>}
              </button>
            );
          })}
        </div>
      }
    >
      <div className="space-y-2">
        {offline && <Alert tone="warning">{t.offline}</Alert>}
        {error && <Alert>{error}</Alert>}
        {panel}
      </div>
      {toast && (
        <div role="status" className="mp-toast fixed inset-x-3 bottom-3 rounded-lg bg-surface-inverse px-3 py-2 text-center text-sm text-fg-inverse shadow-overlay">
          {toast}
        </div>
      )}
    </Shell>
  );
}

function EditLogin({ initial, onCancel, onSaved }: { initial: LoginForm; onCancel: () => void; onSaved: () => void }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pwKey, setPwKey] = useState(0);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await rpc({ type: 'saveLogin', login: { ...f, name: f.name.trim() || (registrableDomain(f.url) ?? f.url) } });
      onSaved();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <h1 className="text-base font-semibold">{initial.id ? t.editLogin : t.addLogin}</h1>
      <Field label={t.name}>{(id) => <Input id={id} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
      <Field label={t.url}>{(id) => <Input id={id} inputMode="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />}</Field>
      <Field label={t.username}>{(id) => <Input id={id} autoComplete="off" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />}</Field>
      <Field label={t.password}>
        {(id) => (
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <PasswordInput key={pwKey} id={id} autoComplete="off" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} showLabel="Hiện" hideLabel="Ẩn" />
            </div>
            <Button
              type="button"
              variant="secondary"
              className="px-3"
              aria-label={t.generate}
              title={t.generate}
              onClick={async () => {
                const { password } = await rpc<{ password: string }>({ type: 'generate' });
                setF((x) => ({ ...x, password }));
                setPwKey((k) => k + 1);
              }}
            >
              <WandSparkles size={15} />
            </Button>
          </div>
        )}
      </Field>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {t.save}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}
