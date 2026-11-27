import { ApiError, type LoginData, TotpError, type VaultStore, parseTotp, registrableDomain, totpCode, totpRemaining } from '@my-password/core';
import { ArrowLeft, Copy, ExternalLink, Eye, EyeOff, Pencil, Plus, RotateCcw, Star, Trash2, WandSparkles, X } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Field, IconButton, Input, PasswordInput, cx, inputClass } from '../components/ui';
import { copySecret } from '../clipboard';
import { GeneratorDialog } from '../generator/GeneratorDialog';
import { useT } from '../i18n';
import { Avatar } from './ItemList';
import type { LoginItem } from './filters';

type Category = { id: string; name: string };

export function CopyRow({ label, value, secret, mono }: { label: string; value: string; secret?: boolean; mono?: boolean }) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return (
    <div className="group rounded-lg px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-900">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="flex items-center gap-1">
        <div data-testid={secret ? 'password-value' : undefined} className={cx('min-w-0 flex-1 truncate text-sm', (mono || secret) && 'font-mono')}>
          {secret && !shown ? '•'.repeat(12) : value}
        </div>
        {secret && (
          <IconButton label={shown ? t.hide : t.show} onClick={() => setShown((s) => !s)}>
            {shown ? <EyeOff size={15} /> : <Eye size={15} />}
          </IconButton>
        )}
        <IconButton
          label={copied ? t.copied : secret ? t.copyPassword : t.copy}
          onClick={async () => {
            const ok = await (secret ? copySecret(value) : navigator.clipboard.writeText(value)).then(() => true, () => false);
            setCopied(ok);
            if (ok) setTimeout(() => setCopied(false), 1500);
          }}
        >
          <Copy size={15} className={copied ? 'text-emerald-600' : undefined} />
        </IconButton>
      </div>
    </div>
  );
}

/** Live 2FA code with a countdown. */
export function TotpRow({ secret }: { secret: string }) {
  const t = useT();
  // The code belongs to the key it was made from: a stale code is never shown for a new key.
  const [state, setState] = useState<{ secret: string; code: string; left: number; period: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const params = useMemo(() => {
    try {
      return parseTotp(secret);
    } catch {
      return null;
    }
  }, [secret]);
  useEffect(() => {
    setCopied(false);
    if (!params) return;
    let live = true;
    const tick = async () => {
      const now = Date.now();
      const code = await totpCode(params, now);
      if (live) setState({ secret, code, left: totpRemaining(params, now), period: params.period });
    };
    void tick();
    const id = setInterval(tick, 1000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [params, secret]);
  if (!params) {
    return (
      <div className="rounded-lg px-3 py-2">
        <div className="text-xs text-zinc-500">{t.totpCode}</div>
        <div className="text-sm text-red-600 dark:text-red-400">{t.totpInvalid}</div>
      </div>
    );
  }
  if (!state || state.secret !== secret) return null;
  return (
    <div className="flex items-center gap-1 rounded-lg px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-900">
      <div className="min-w-0 flex-1">
        <div className="text-xs text-zinc-500">{t.totpCode}</div>
        <div data-testid="totp-code" className="font-mono text-lg tracking-widest tabular-nums">
          {state.code.replace(/^(\d{3,4})(\d{3,4})$/, '$1 $2')}
        </div>
      </div>
      <svg viewBox="0 0 20 20" className="size-6 -rotate-90" aria-label={`${state.left}s`}>
        <circle cx="10" cy="10" r="8" fill="none" strokeWidth="3" className="stroke-zinc-200 dark:stroke-zinc-700" />
        <circle cx="10" cy="10" r="8" fill="none" strokeWidth="3" strokeDasharray={`${(state.left / state.period) * 50.3} 50.3`} className={state.left <= 5 ? 'stroke-red-500' : 'stroke-accent-500'} />
      </svg>
      <IconButton
        label={copied ? t.copied : t.copyTotp}
        onClick={async () => {
          await navigator.clipboard.writeText(state.code).then(() => setCopied(true), () => setCopied(false));
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        <Copy size={15} className={copied ? 'text-emerald-600' : undefined} />
      </IconButton>
    </div>
  );
}

function PasswordHistory({ history }: { history: NonNullable<LoginData['history']> }) {
  const t = useT();
  return (
    <details className="group rounded-lg border border-zinc-200 dark:border-zinc-800">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium select-none">{t.passwordHistory(history.length)}</summary>
      <div className="-mt-1 px-0 pb-1">
        {history.map((h, i) => (
          <CopyRow key={i} label={`${t.changedAt}: ${t.dateTime(h.changedAt)}`} value={h.password} secret />
        ))}
      </div>
    </details>
  );
}

function ViewItem({ item, categories, onEdit, onTrash, onRestore, onPurge, onToggleFavorite }: {
  item: LoginItem;
  categories: Category[];
  onEdit: () => void;
  onTrash: () => void;
  onRestore: () => void;
  onPurge: () => void;
  onToggleFavorite: () => void;
}) {
  const t = useT();
  const d = item.data;
  const category = categories.find((c) => c.id === d.categoryId)?.name ?? t.uncategorized;
  const inTrash = !!item.deletedAt;
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <Avatar name={d.name} url={d.urls[0]?.url} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">{d.name || t.untitled}</h2>
          <p className="text-sm text-zinc-500">{category}</p>
        </div>
        {!inTrash && (
          <IconButton label={t.favorite} onClick={onToggleFavorite}>
            <Star size={17} className={d.favorite ? 'fill-amber-400 text-amber-400' : undefined} />
          </IconButton>
        )}
      </div>
      {inTrash && <Alert tone="warning">{t.inTrashNotice}</Alert>}
      <div className="-mx-3 space-y-0.5">
        <CopyRow label={t.username} value={d.username} />
        <CopyRow label={t.password} value={d.password} secret />
        {d.totp && <TotpRow key={item.id} secret={d.totp} />}
        {d.urls.map((u, i) => (
          <div key={i} className="flex items-center gap-1 rounded-lg px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-900">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-zinc-500">
                {t.urls} · {u.match === 'host' ? t.matchHost : t.matchDomain}
              </div>
              <div className="truncate text-sm">{u.url}</div>
            </div>
            {/^https?:\/\//i.test(u.url) && (
              <a href={u.url} target="_blank" rel="noopener noreferrer" title={t.open} aria-label={t.open} className="inline-flex size-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <ExternalLink size={15} />
              </a>
            )}
          </div>
        ))}
        {d.notes && (
          <div className="rounded-lg px-3 py-2">
            <div className="text-xs text-zinc-500">{t.notes}</div>
            <p className="text-sm whitespace-pre-wrap">{d.notes}</p>
          </div>
        )}
      </div>
      {!!d.history?.length && <PasswordHistory history={d.history} />}
      {d.passwordUpdatedAt && (
        <p className="text-xs text-zinc-500">
          {t.passwordUpdated}: {t.dateTime(d.passwordUpdatedAt)}
        </p>
      )}
      <div className="flex flex-wrap gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        {inTrash ? (
          <>
            <Button variant="secondary" onClick={onRestore}>
              <RotateCcw size={15} /> {t.restore}
            </Button>
            <Button variant="danger" onClick={() => window.confirm(t.deleteForeverConfirm) && onPurge()}>
              <Trash2 size={15} /> {t.deleteForever}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onEdit}>
              <Pencil size={15} /> {t.edit}
            </Button>
            <Button variant="ghost" onClick={onTrash}>
              <Trash2 size={15} /> {t.moveToTrash}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function EditItem({ initial, categories, store, onSave, onCancel }: { initial: LoginData; categories: Category[]; store: VaultStore; onSave: (d: LoginData) => Promise<void>; onCancel: () => void }) {
  const t = useT();
  const [d, setD] = useState<LoginData>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [genOpen, setGenOpen] = useState(false);
  const [pwKey, setPwKey] = useState(0);
  const set = <K extends keyof LoginData>(k: K, v: LoginData[K]) => setD((x) => ({ ...x, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const urls = d.urls.map((u) => ({ ...u, url: u.url.trim() })).filter((u) => u.url);
    let name = d.name.trim();
    if (!name) name = (urls[0] && registrableDomain(urls[0].url)) || '';
    const totp = (d.totp ?? '').trim();
    if (totp) {
      try {
        parseTotp(totp);
      } catch (err) {
        setError(err instanceof TotpError ? t.totpInvalid : String(err));
        setBusy(false);
        return;
      }
    }
    try {
      // passwordUpdatedAt and history are maintained by withPasswordChange on save.
      await onSave({ ...d, name, urls, totp: totp || undefined });
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'item_too_large' ? t.itemTooLarge : err instanceof ApiError && err.code === 'item_limit' ? t.itemLimit : `${t.saveFailed}: ${err instanceof Error ? err.message : String(err)}`);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={t.name}>{(id) => <Input id={id} autoFocus value={d.name} onChange={(e) => set('name', e.target.value)} />}</Field>
      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">{t.urls}</span>
        {d.urls.map((u, i) => (
          <div key={i} className="flex gap-2">
            <Input
              aria-label={`${t.urls} ${i + 1}`}
              placeholder="https://"
              inputMode="url"
              value={u.url}
              onChange={(e) => set('urls', d.urls.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
            />
            <select
              aria-label={t.matchDomain}
              className={cx(inputClass, 'w-36 shrink-0')}
              value={u.match}
              onChange={(e) => set('urls', d.urls.map((x, j) => (j === i ? { ...x, match: e.target.value as 'domain' | 'host' } : x)))}
            >
              <option value="domain">{t.matchDomain}</option>
              <option value="host">{t.matchHost}</option>
            </select>
            <IconButton label={t.delete} className="mt-1" onClick={() => set('urls', d.urls.filter((_, j) => j !== i))}>
              <X size={15} />
            </IconButton>
          </div>
        ))}
        <Button type="button" variant="ghost" size="sm" onClick={() => set('urls', [...d.urls, { url: '', match: 'domain' }])}>
          <Plus size={14} /> {t.addUrl}
        </Button>
      </div>
      <Field label={t.username}>
        {(id) => <Input id={id} autoComplete="off" spellCheck={false} value={d.username} onChange={(e) => set('username', e.target.value)} />}
      </Field>
      <Field label={t.password}>
        {(id) => (
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <PasswordInput key={pwKey} id={id} autoComplete="new-password" value={d.password} onChange={(e) => set('password', e.target.value)} showLabel={t.show} hideLabel={t.hide} />
            </div>
            <Button type="button" variant="secondary" onClick={() => setGenOpen(true)} aria-label={t.generator} title={t.generator} className="px-3">
              <WandSparkles size={16} />
            </Button>
          </div>
        )}
      </Field>
      <GeneratorDialog
        open={genOpen}
        onOpenChange={setGenOpen}
        store={store}
        onUse={(pw) => {
          set('password', pw);
          setPwKey((k) => k + 1);
        }}
      />
      <Field label={t.totp} hint={t.totpHint}>
        {(id) => <Input id={id} autoComplete="off" spellCheck={false} className="font-mono" value={d.totp ?? ''} onChange={(e) => set('totp', e.target.value)} />}
      </Field>
      <Field label={t.category}>
        {(id) => (
          <select id={id} className={inputClass} value={d.categoryId ?? ''} onChange={(e) => set('categoryId', e.target.value || null)}>
            <option value="">{t.uncategorized}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label={t.notes}>
        {(id) => <textarea id={id} rows={4} className={cx(inputClass, 'h-auto py-2')} value={d.notes} onChange={(e) => set('notes', e.target.value)} />}
      </Field>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? t.saving : t.save}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}

export type DetailMode = { kind: 'view'; item: LoginItem } | { kind: 'edit'; item: LoginItem | null; draft: LoginData };

export function ItemDetail(props: {
  mode: DetailMode;
  categories: Category[];
  store: VaultStore;
  notice: ReactNode;
  onBack: () => void;
  onEdit: () => void;
  onCancel: () => void;
  onSave: (id: string | null, d: LoginData, baseRevision?: number) => Promise<void>;
  onTrash: (id: string) => void;
  onRestore: (id: string) => void;
  onPurge: (id: string) => void;
}) {
  const t = useT();
  const { mode } = props;
  return (
    <div className="mx-auto max-w-xl p-5 sm:p-6">
      <button onClick={props.onBack} className="mb-4 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-800 md:hidden dark:hover:text-zinc-200">
        <ArrowLeft size={15} /> {t.back2}
      </button>
      {props.notice && <div className="mb-4">{props.notice}</div>}
      {mode.kind === 'view' ? (
        <ViewItem
          item={mode.item}
          categories={props.categories}
          onEdit={props.onEdit}
          onTrash={() => props.onTrash(mode.item.id)}
          onRestore={() => props.onRestore(mode.item.id)}
          onPurge={() => props.onPurge(mode.item.id)}
          onToggleFavorite={() => void props.onSave(mode.item.id, { ...mode.item.data, favorite: !mode.item.data.favorite }, mode.item.revision)}
        />
      ) : (
        <EditItem
          key={mode.item?.id ?? 'new'}
          initial={mode.draft}
          categories={props.categories}
          store={props.store}
          onSave={(d) => props.onSave(mode.item?.id ?? null, d)}
          onCancel={props.onCancel}
        />
      )}
    </div>
  );
}
