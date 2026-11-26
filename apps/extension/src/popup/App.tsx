import { registrableDomain } from '@my-password/core';
import { Alert, Button, Field, IconButton, Input, PasswordInput } from '@my-password/ui';
import { ExternalLink, KeyRound, Lock, LogOut, MousePointerClick, Pencil, Plus, RefreshCw, Search, Timer, TriangleAlert, User, WandSparkles } from 'lucide-react';
import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { errorText, t } from '../i18n';
import { type ItemSummary, type ListResult, type LoginForm, type StateInfo, rpc } from '../shared/messages';

function Shell({ children, header }: { children: ReactNode; header?: ReactNode }) {
  return (
    <div className="flex min-h-[420px] w-[360px] flex-col">
      <header className="flex items-center gap-2 border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
        <img src="icons/icon-32.png" alt="" className="size-5" />
        <span className="font-semibold">{t.appName}</span>
        <div className="ml-auto flex items-center">{header}</div>
      </header>
      <main className="flex-1 p-3">{children}</main>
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

  if (!state) return <Shell>{error ? <Alert>{error}</Alert> : <p className="p-4 text-sm text-zinc-500">{t.loading}</p>}</Shell>;
  switch (state.status) {
    case 'noServer':
      return <ServerScreen onDone={setState} initial={state.serverUrl ?? ''} />;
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

function ServerScreen({ onDone, initial }: { onDone: (s: StateInfo) => void; initial: string }) {
  const [url, setUrl] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.serverBody}</p>
        <Field label={t.serverUrl}>{(id) => <Input id={id} autoFocus placeholder="https://vault.example.com" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} />}</Field>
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
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.signInBody}</p>
        <p className="truncate text-xs text-zinc-500">{state.serverUrl}</p>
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
        <button className="w-full text-center text-sm text-accent-600 hover:underline" onClick={onChangeServer}>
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
        {state.email && <p className="truncate text-xs text-zinc-500">{state.email}</p>}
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

function ItemRow({ item, onCopied, onEdit, onFill, onError }: { item: ItemSummary; onCopied: (what: string) => void; onEdit: (id: string) => void; onFill?: (id: string) => void; onError: (e: unknown) => void }) {
  const letter = (item.name || '?').charAt(0).toUpperCase();
  return (
    <li className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60" data-testid="popup-item">
      <div aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent-600 text-sm font-semibold text-white">
        {letter}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 truncate text-sm font-medium">
          {item.name}
          {item.insecure && <TriangleAlert size={13} className="shrink-0 text-amber-500" aria-label={t.insecure} />}
        </div>
        <div className="truncate text-xs text-zinc-500">{item.username || registrableDomain(item.url) || '—'}</div>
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

function VaultScreen({ state, onLocked }: { state: StateInfo; onLocked: () => void }) {
  const [data, setData] = useState<ListResult | null>(null);
  const [query, setQuery] = useState('');
  const [offline, setOffline] = useState(state.offline);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<LoginForm | null>(null);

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

  const results = useMemo(() => {
    if (!data || !query.trim()) return null;
    const q = query.trim().toLowerCase();
    return data.all.filter((i) => [i.name, i.username, i.url].some((f) => f.toLowerCase().includes(q)));
  }, [data, query]);

  const onCopied = (what: string) => {
    setToast(`${t.copied}: ${what}`);
    setTimeout(() => setToast(null), 1500);
  };
  const openEdit = async (id: string) => {
    try {
      setEditing(await rpc<LoginForm>({ type: 'getLogin', id }));
    } catch (e) {
      setError(errorText(e));
    }
  };
  const openAdd = () => {
    const origin = data?.pageUrl ? new URL(data.pageUrl).origin : '';
    setEditing({ id: null, name: data?.pageUrl ? (registrableDomain(data.pageUrl) ?? '') : '', url: origin, username: '', password: '' });
  };

  if (editing) {
    return (
      <Shell>
        <EditLogin
          initial={editing}
          onCancel={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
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
  const section = (title: string, items: ItemSummary[], empty: string, canFill = false) => (
    <section className="space-y-1">
      <h2 className="px-2 text-xs font-semibold tracking-wide text-zinc-500 uppercase">{title}</h2>
      {items.length ? (
        <ul>{items.map((i) => <ItemRow key={i.id} item={i} onCopied={onCopied} onEdit={(id) => void openEdit(id)} onFill={canFill ? (id) => void fill(id) : undefined} onError={(e) => setError(errorText(e))} />)}</ul>
      ) : (
        <p className="px-2 py-1 text-sm text-zinc-500">{empty}</p>
      )}
    </section>
  );

  return (
    <Shell
      header={
        <>
          <IconButton label={t.addLogin} onClick={openAdd}>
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
    >
      <div className="space-y-3">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-zinc-400" />
          <Input autoFocus type="search" aria-label={t.search} placeholder={t.search} value={query} onChange={(e) => setQuery(e.target.value)} className="h-9 pl-8" />
        </div>
        {offline && <Alert tone="warning">{t.offline}</Alert>}
        {error && <Alert>{error}</Alert>}
        {data &&
          (results ? (
            section(t.allItems, results, t.noResults)
          ) : (
            <>
              {data.pageUrl && section(`${t.thisPage} · ${registrableDomain(data.pageUrl) ?? ''}`, data.current, t.noMatches, true)}
              {section(t.allItems, data.all, t.noItems)}
            </>
          ))}
      </div>
      {toast && (
        <div role="status" className="fixed inset-x-3 bottom-3 rounded-lg bg-zinc-900 px-3 py-2 text-center text-sm text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900">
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
