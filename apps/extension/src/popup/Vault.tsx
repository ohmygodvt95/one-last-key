import { registrableDomain } from '@my-password/core';
import { Badge, Button, EmptyState, IconButton, ItemAvatar, Kbd, SearchInput, SkeletonRows, Tooltip, cx, useToast } from '@my-password/ui';
import { ChevronLeft, ChevronRight, CreditCard, FolderClosed, Globe, History, KeyRound, LayoutGrid, Lock, Pencil, ShieldEllipsis, Plus, SearchX, Star, Timer, TriangleAlert, User, WandSparkles } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { errorText, t } from '../i18n';
import { type ItemSummary, type ListResult, type LoginForm, type ScanOutcome, type StateInfo, rpc } from '../shared/messages';
import { AccountMenu, useSignOut } from './AccountMenu';
import { ResetPasswordDialog } from './ResetPassword';
import { Shell } from './App';
import { copyText } from './clipboard';
import { EditLogin } from './EditLogin';
import { Generator } from './Generator';
import { CardDetail, ItemDetail } from './ItemDetail';
import { Notice } from './Notice';
import { type Entry, type ListTab, type TabId, buildView, cardLine, codeItems, defaultTab, entriesOf, fillableIds, moveIndex, primaryAction } from './rows';
import { Codes } from './Codes';
import { AddCode } from './AddCode';

const TABS: [TabId, string, typeof Globe][] = [
  ['page', t.thisPage, Globe],
  ['favorites', t.favorites, Star],
  ['recent', t.recent, History],
  ['all', t.allItems, LayoutGrid],
  ['codes', t.tabCodes, Timer],
  ['generator', t.tabGenerator, WandSparkles],
];
const labels = () => ({ thisPage: t.thisPage, favorites: t.favorites, recent: t.recent, allItems: t.allItems, uncategorized: t.uncategorized, otherResults: t.otherResults });
const EMPTY: Record<ListTab | 'noResults', [string, string]> = {
  page: [t.emptyPage, t.emptyPageHint],
  favorites: [t.emptyFavorites, t.emptyFavoritesHint],
  recent: [t.emptyRecent, t.emptyRecentHint],
  all: [t.emptyAll, t.emptyAllHint],
  noResults: [t.emptySearch, t.emptySearchHint],
};

/** What copying did, for the toast. Secrets leave the clipboard again after 30 seconds. */
export type Copier = (what: string, text: string, secret: boolean) => Promise<void>;

/** A row's icon button. Its name says which item ("Sửa: GitHub"); the tooltip only what it does, since the row is right there. */
function RowAction({ action, item, onClick, children }: { action: string; item: string; onClick: () => void; children: ReactNode }) {
  return (
    <IconButton label={`${action}: ${item}`} tooltip={action} tooltipAlign="end" className="size-7" onClick={onClick}>
      {children}
    </IconButton>
  );
}

/** A payment card in the list: the row copies the number; the holder, expiry and code are in its detail. */
function CardRow({ item, id, active, onActive, onPrimary, onCopyCvv, onDetail }: { item: ItemSummary; id: string; active: boolean; onActive: () => void; onPrimary: () => void; onCopyCvv: () => void; onDetail: () => void }) {
  return (
    <li data-testid="popup-item" data-kind="card" className="relative" onMouseMove={() => !active && onActive()} onFocus={() => !active && onActive()}>
      <button
        type="button"
        id={id}
        data-active={active}
        aria-label={`${t.copyCardNumber}: ${item.name}`}
        onClick={onPrimary}
        className="flex h-row w-full scroll-my-9 items-center gap-3 rounded-control px-2.5 text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[active=true]:bg-accent-soft"
      >
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-control bg-surface-sunken text-fg-muted ring-1 ring-border ring-inset">
          <CreditCard size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm leading-5 font-medium">
            <span className="truncate">{item.name || t.card}</span>
            {item.favorite && <Star size={12} className="shrink-0 fill-accent text-accent" aria-hidden />}
          </span>
          <span className="block truncate text-xs leading-4 text-fg-subtle">{(item.card && cardLine(item.card)) || t.card}</span>
        </span>
      </button>
      <div
        className={cx(
          'absolute inset-y-1 right-1 flex items-center rounded-control bg-linear-to-r from-transparent via-accent-soft via-25% to-accent-soft pl-7 transition-opacity duration-100',
          active ? 'opacity-100' : 'opacity-0',
        )}
      >
        {item.card?.hasCvv && (
          <RowAction action={t.copyCvv} item={item.name} onClick={onCopyCvv}>
            <ShieldEllipsis size={15} />
          </RowAction>
        )}
        <RowAction action={t.details} item={item.name} onClick={onDetail}>
          <ChevronRight size={16} />
        </RowAction>
      </div>
    </li>
  );
}

function ItemRow({
  item,
  id,
  active,
  fills,
  onActive,
  onPrimary,
  onCopyUsername,
  onCopyPassword,
  onCopyTotp,
  onEdit,
  onDetail,
}: {
  item: ItemSummary;
  id: string;
  active: boolean;
  /** The row's own action is "fill"; otherwise it copies the password. */
  fills: boolean;
  onActive: () => void;
  onPrimary: () => void;
  onCopyUsername: () => void;
  onCopyPassword: () => void;
  onCopyTotp: () => void;
  onEdit: () => void;
  onDetail: () => void;
}) {
  return (
    <li data-testid="popup-item" className="relative" onMouseMove={() => !active && onActive()} onFocus={() => !active && onActive()}>
      <button
        type="button"
        id={id}
        data-active={active}
        aria-label={`${fills ? t.fillPage : t.copyPassword}: ${item.name}`}
        onClick={onPrimary}
        className="flex h-row w-full scroll-my-9 items-center gap-3 rounded-control px-2.5 text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[active=true]:bg-accent-soft"
      >
        {/* A steady colour per site, so rows are recognisable at a glance. */}
        <ItemAvatar name={item.name || '?'} seed={registrableDomain(item.url) ?? item.name} size={32} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm leading-5 font-medium">
            <span className="truncate">{item.name}</span>
            {item.favorite && <Star size={12} className="shrink-0 fill-accent text-accent" aria-hidden />}
            {item.insecure && <TriangleAlert size={13} className="shrink-0 text-warning" aria-label={t.insecure} />}
          </span>
          <span className="block truncate text-xs leading-4 text-fg-subtle">{item.username || registrableDomain(item.url) || '—'}</span>
        </span>
      </button>
      {/* Secondary actions: over the row's right end while it is highlighted or holds focus. */}
      <div
        className={cx(
          'absolute inset-y-1 right-1 flex items-center rounded-control bg-linear-to-r from-transparent via-accent-soft via-25% to-accent-soft pl-7 transition-opacity duration-100',
          active ? 'opacity-100' : 'opacity-0',
        )}
      >
        {item.username && (
          <RowAction action={t.copyUsername} item={item.name} onClick={onCopyUsername}>
            <User size={15} />
          </RowAction>
        )}
        {fills && (
          <RowAction action={t.copyPassword} item={item.name} onClick={onCopyPassword}>
            <KeyRound size={15} />
          </RowAction>
        )}
        {item.hasTotp && (
          <RowAction action={t.copyTotp} item={item.name} onClick={onCopyTotp}>
            <Timer size={15} />
          </RowAction>
        )}
        <RowAction action={t.editLogin} item={item.name} onClick={onEdit}>
          <Pencil size={14} />
        </RowAction>
        <RowAction action={t.details} item={item.name} onClick={onDetail}>
          <ChevronRight size={16} />
        </RowAction>
      </div>
    </li>
  );
}

export function VaultScreen({ state, onLocked, onSignedOut }: { state: StateInfo; onLocked: () => void; onSignedOut: (s: StateInfo) => void }) {
  const toast = useToast();
  const [data, setData] = useState<ListResult | null>(null);
  const [query, setQuery] = useState('');
  const [offline, setOffline] = useState(state.offline);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<LoginForm | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  // "Add 2FA code": open (with what a picked box held, when the popup reopens after one), or null.
  const [adding, setAdding] = useState<{ initial: ScanOutcome | null } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [picked, setPicked] = useState<TabId | null>(null);
  // In "All": undefined = the list of categories, null = uncategorized, otherwise a category id.
  const [category, setCategory] = useState<string | null | undefined>(undefined);
  const [index, setIndex] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const listId = useId();
  const fail = useCallback((e: unknown) => setError(errorText(e)), []);
  const { signOut, dialog } = useSignOut(onSignedOut, fail);

  const load = useCallback(async () => {
    try {
      setData(await rpc<ListResult>({ type: 'list' }));
    } catch (e) {
      if ((e as { code?: string }).code === 'locked') return onLocked();
      fail(e);
    }
  }, [onLocked, fail]);
  useEffect(() => void load(), [load]);
  // Back from "pick an area" on the page: carry on where the person left off.
  useEffect(() => {
    rpc<ScanOutcome | null>({ type: 'scanOutcome' }).then(
      (initial) => initial && (setPicked('codes'), setAdding({ initial })),
      () => {},
    );
  }, []);

  const tab: TabId = picked ?? defaultTab(data);
  const view = useMemo(() => (data && tab !== 'generator' && tab !== 'codes' ? buildView(data, { tab, category, query }, labels()) : null), [data, tab, category, query]);
  const codes = useMemo(() => (data && tab === 'codes' ? codeItems(data, query) : []), [data, tab, query]);
  const entries = useMemo(() => (view ? entriesOf(view) : []), [view]);
  const fillable = useMemo(() => fillableIds(data), [data]);
  const at = Math.min(index, Math.max(0, entries.length - 1));
  const current: Entry | undefined = entries[at];
  // A new list starts at its first row.
  useEffect(() => setIndex(0), [tab, category, query]);
  useEffect(() => {
    document.getElementById(`${listId}-${at}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [at, listId, entries]);

  const pick = (id: TabId) => {
    setPicked(id);
    setQuery('');
    setCategory(undefined);
    if (id !== 'generator') search.current?.focus();
  };

  const copy: Copier = async (what, text, secret) => {
    if (await copyText(text, { secret })) toast.show({ id: 'copy', tone: 'success', message: secret ? `${t.copied}: ${what} · ${t.clearsIn30}` : `${t.copied}: ${what}` });
    else toast.show({ id: 'copy', tone: 'danger', message: t.copyFailed });
  };
  const copyPassword = async (item: ItemSummary) => {
    try {
      const { password } = await rpc<{ password: string }>({ type: 'reveal', id: item.id });
      await copy(t.password, password, true);
      void load(); // "Recent" follows what was just used
    } catch (e) {
      fail(e);
    }
  };
  const copyTotp = async (item: ItemSummary) => {
    try {
      const { code } = await rpc<{ code: string }>({ type: 'totp', id: item.id });
      await copy(t.totpCode, code, true);
      void load();
    } catch (e) {
      fail(e); // e.g. a stored 2FA key that is not valid
    }
  };
  const copyCard = async (item: ItemSummary, what: 'number' | 'cvv') => {
    try {
      const card = await rpc<{ number: string; cvv: string }>({ type: 'revealCard', id: item.id });
      await copy(what === 'number' ? t.cardNumber : t.cardCvv, card[what], true);
      void load();
    } catch (e) {
      fail(e);
    }
  };
  const fill = async (item: ItemSummary) => {
    try {
      await rpc({ type: 'fillTab', id: item.id });
      window.close();
    } catch (e) {
      fail(e);
    }
  };
  const primary = (item: ItemSummary) => {
    const action = primaryAction(item, fillable);
    return action === 'copyCardNumber' ? copyCard(item, 'number') : action === 'fill' ? fill(item) : copyPassword(item);
  };
  const openEdit = async (id: string) => {
    try {
      setEditing(await rpc<LoginForm>({ type: 'getLogin', id }));
    } catch (e) {
      fail(e);
    }
  };
  const openAdd = (password = '') => {
    const origin = data?.pageUrl ? new URL(data.pageUrl).origin : '';
    setEditing({ id: null, name: data?.pageUrl ? (registrableDomain(data.pageUrl) ?? '') : '', url: origin, username: '', password });
  };
  const sync = async () => {
    toast.show({ id: 'sync', message: t.syncing, duration: 0 });
    try {
      const res = await rpc<{ offline: boolean }>({ type: 'sync' });
      setOffline(res.offline);
      await load();
      toast.show(res.offline ? { id: 'sync', tone: 'danger', message: t.syncOffline } : { id: 'sync', tone: 'success', message: t.synced, duration: 2000 });
    } catch (e) {
      toast.dismiss('sync');
      fail(e);
    }
  };
  const activate = (e: Entry) => (e.type === 'category' ? setCategory(e.group.id) : void primary(e.item));
  const openDetail = (e: Entry) => (e.type === 'category' ? setCategory(e.group.id) : setDetailId(e.item.id));

  /** Keys of the list view. They work from the search field and from anywhere else in the popup. */
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (e.defaultPrevented || target.closest('[role="menu"], [role="alertdialog"], [role="dialog"]')) return;
    const inSearch = target === search.current;
    const typing = !inSearch && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement);
    if (typing || tab === 'generator' || tab === 'codes' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      setIndex(moveIndex(at, entries.length, e.key));
      search.current?.focus();
    } else if (e.key === 'Enter' && inSearch && current) {
      e.preventDefault();
      activate(current);
    } else if (e.key === 'ArrowRight' && current && (inSearch ? search.current!.selectionStart === query.length : target === document.body || !!target.closest('li'))) {
      e.preventDefault();
      openDetail(current);
    } else if (e.key === 'Escape' && (query || category !== undefined)) {
      e.preventDefault(); // keep the popup open: first clear the search, then leave the category
      if (query) setQuery('');
      else setCategory(undefined);
      search.current?.focus();
    } else if (!inSearch && e.key.length === 1 && e.key !== ' ') {
      search.current?.focus(); // type anywhere to filter
    }
  };

  if (adding) {
    return (
      <AddCode
        initial={adding.initial}
        onCopy={(item) => void copyTotp(item)}
        onClose={() => {
          setAdding(null);
          setPicked('codes');
          void load();
        }}
      />
    );
  }
  if (editing) {
    return (
      <EditLogin
        initial={editing}
        onCancel={() => setEditing(null)}
        onSaved={async () => {
          setEditing(null);
          toast.show({ id: 'saved', tone: 'success', message: t.saved, duration: 2000 });
          await load();
        }}
      />
    );
  }
  const detail = detailId ? (data?.all.find((i) => i.id === detailId) ?? null) : null;
  if (detail?.kind === 'card') return <CardDetail item={detail} copy={copy} onBack={() => setDetailId(null)} onUsed={() => void load()} onError={fail} />;
  if (detail) {
    const here = data?.current.find((i) => i.id === detail.id);
    return (
      <ItemDetail
        item={here ?? detail}
        fills={fillable.has(detail.id)}
        copy={copy}
        onBack={() => setDetailId(null)}
        onFill={() => void fill(detail)}
        onEdit={() => (setDetailId(null), void openEdit(detail.id))}
        onUsed={() => void load()}
        onError={fail}
      />
    );
  }

  let rowNo = 0;
  const list = view && (
    <div key={`${tab}:${category ?? ''}`} id={listId} className="mp-fade">
      {view.sections.map((s) => (
        <section key={s.id} className="px-1.5 pb-2">
          <div className="sticky top-0 z-10 flex h-9 items-center gap-1.5 bg-surface-raised px-2.5">
            {view.back && (
              <IconButton label={t.back} className="-ml-2 size-7" onClick={() => (setCategory(undefined), search.current?.focus())}>
                <ChevronLeft size={16} />
              </IconButton>
            )}
            <h2 className="truncate text-2xs font-semibold tracking-wide text-fg-subtle uppercase">{s.title}</h2>
            {s.count > 0 && <Badge>{s.count}</Badge>}
          </div>
          <ul className="space-y-px">
            {s.groups.map((g) => {
              const n = rowNo++;
              return (
                <li key={g.id ?? ''} onMouseMove={() => n !== at && setIndex(n)}>
                  <button
                    type="button"
                    id={`${listId}-${n}`}
                    data-active={n === at}
                    data-testid="popup-category"
                    onClick={() => setCategory(g.id)}
                    className="flex h-row w-full scroll-my-9 items-center gap-3 rounded-control px-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[active=true]:bg-accent-soft"
                  >
                    <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-control', g.id === null ? 'bg-surface-sunken text-fg-subtle' : 'bg-accent-soft text-accent-text')}>
                      <FolderClosed size={16} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{g.name}</span>
                    <span className="text-xs text-fg-subtle tabular-nums">{g.count}</span>
                    <ChevronRight size={15} className="text-fg-subtle" />
                  </button>
                </li>
              );
            })}
            {s.items.map((i) => {
              const n = rowNo++;
              if (i.kind === 'card')
                return <CardRow key={i.id} id={`${listId}-${n}`} item={i} active={n === at} onActive={() => setIndex(n)} onPrimary={() => void primary(i)} onCopyCvv={() => void copyCard(i, 'cvv')} onDetail={() => setDetailId(i.id)} />;
              return (
                <ItemRow
                  key={i.id}
                  id={`${listId}-${n}`}
                  item={i}
                  active={n === at}
                  fills={fillable.has(i.id)}
                  onActive={() => setIndex(n)}
                  onPrimary={() => void primary(i)}
                  onCopyUsername={() => void copy(t.username, i.username, false)}
                  onCopyPassword={() => void copyPassword(i)}
                  onCopyTotp={() => void copyTotp(i)}
                  onEdit={() => void openEdit(i.id)}
                  onDetail={() => setDetailId(i.id)}
                />
              );
            })}
          </ul>
        </section>
      ))}
      {view.empty !== 'none' && (
          <EmptyState className="!px-4 !py-8" icon={view.empty === 'noResults' ? <SearchX size={22} /> : view.empty === 'favorites' ? <Star size={22} /> : view.empty === 'recent' ? <History size={22} /> : <KeyRound size={22} />} title={EMPTY[view.empty][0]} description={EMPTY[view.empty][1]} />
      )}
    </div>
  );

  const enterHint = !current ? null : current.type === 'category' ? t.hintOpen : { fill: t.hintFill, copyPassword: t.hintCopyPassword, copyCardNumber: t.hintCopyCardNumber }[primaryAction(current.item, fillable)];
  return (
    <div onKeyDown={onKeyDown}>
      <Shell
        lead={<AccountMenu state={state} onSync={() => void sync()} onSignOut={() => setTimeout(() => void signOut())} onForgot={() => setTimeout(() => setResetOpen(true))} />}
        actions={
          <>
            <IconButton label={t.addLogin} onClick={() => openAdd()}>
              <Plus size={17} />
            </IconButton>
            <IconButton label={t.lock} tooltipAlign="end" onClick={async () => (await rpc({ type: 'lock' }).catch(fail), onLocked())}>
              <Lock size={15} />
            </IconButton>
          </>
        }
      >
        <div className="shrink-0 space-y-2 border-b px-3 pt-2.5 pb-2.5">
          <SearchInput
            ref={search}
            autoFocus
            value={query}
            onValueChange={(v) => {
              setQuery(v);
              if (tab === 'generator' && v) setPicked(null); // searching leaves the generator
            }}
            placeholder={t.search}
            aria-label={t.search}
            clearLabel={t.clearSearch}
            aria-controls={listId}
            aria-activedescendant={current ? `${listId}-${at}` : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          <div role="tablist" className="flex gap-1 rounded-control bg-surface-sunken p-0.5">
            {TABS.map(([id, label, Icon]) => {
              const selected = tab === id;
              const button = (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={label}
                  onClick={() => pick(id)}
                  className={cx(
                    'focus-ring flex h-7 min-w-9 items-center justify-center gap-1.5 overflow-hidden rounded-md px-2 text-xs font-medium whitespace-nowrap transition-[flex-grow,background-color,color,box-shadow] duration-200 ease-out-quick active:!scale-100',
                    selected ? 'grow bg-surface-raised text-fg shadow-raised' : 'grow-0 text-fg-subtle hover:text-fg',
                  )}
                >
                  <Icon size={14} className={cx('shrink-0', selected && 'text-accent-text')} />
                  {selected && <span className="mp-fade truncate">{label}</span>}
                </button>
              );
              // The selected tab shows its name; the others are icons and get it as a tooltip.
              return selected ? (
                button
              ) : (
                <Tooltip key={id} label={label}>
                  {button}
                </Tooltip>
              );
            })}
          </div>
        </div>
        <main className="min-h-0 flex-1 overflow-y-auto">
          {(offline || error) && (
            <div className="space-y-2 px-3 pt-2.5">
              {offline && <Notice tone="offline">{t.offline}</Notice>}
              {error && (
                <Notice onDismiss={() => setError(null)} dismissLabel={t.dismiss}>
                  {error}
                </Notice>
              )}
            </div>
          )}
          {tab === 'generator' ? (
            <div className="p-3">
              <Generator
                canFill={!!data?.pageUrl}
                onCopy={(password) => copy(t.password, password, true)}
                onSave={openAdd}
                onFilled={() => window.close()}
                onError={fail}
              />
            </div>
          ) : tab === 'codes' ? (
            data ? <Codes items={codes} searching={!!query.trim()} onCopy={(item) => void copyTotp(item)} onAdd={() => setAdding({ initial: null })} onError={fail} /> : <SkeletonRows count={6} label={t.loading} className="p-1.5 pt-3" />
          ) : list ? (
            list
          ) : error ? (
            <div className="px-3 pt-3">
              <Button variant="secondary" className="w-full" onClick={() => (setError(null), void load())}>
                {t.retry}
              </Button>
            </div>
          ) : (
            <SkeletonRows count={6} label={t.loading} className="p-1.5 pt-3" />
          )}
        </main>
        {tab !== 'generator' && tab !== 'codes' && (
          <footer aria-hidden className="flex h-8 shrink-0 items-center gap-3 border-t bg-surface px-3 text-2xs text-fg-subtle">
            {entries.length > 1 && (
              <span className="flex items-center gap-1">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd>
                {t.hintMove}
              </span>
            )}
            {enterHint && (
              <span className="flex min-w-0 items-center gap-1">
                <Kbd>↵</Kbd>
                <span className="truncate">{enterHint}</span>
              </span>
            )}
            {current?.type === 'item' && (
              <span className="ml-auto flex items-center gap-1">
                <Kbd>→</Kbd>
                {t.details}
              </span>
            )}
          </footer>
        )}
        {dialog}
        <ResetPasswordDialog state={state} open={resetOpen} onOpenChange={setResetOpen} onDone={() => {}} />
      </Shell>
    </div>
  );
}
