import { Button, IconButton, ItemAvatar, LogoTile, PasswordText, Select, Spinner, inputBaseClass } from '@my-password/ui';
import { Check, Eye, EyeOff, Lock, X } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import type { SaveInfo } from '../background/content';
import { errorText, t } from '../i18n';
import { rpc } from '../shared/messages';
import { useBackgroundMessages, usePoll, useReportHeight } from './useFrame';
import { useVisibleGuard } from './useVisibleGuard';

/** How long the "saved" confirmation stays before the bar closes itself. */
const SAVED_NOTICE_MS = 1600;

function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center gap-2 px-3">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="w-[4.5rem] shrink-0 text-xs text-fg-subtle">
          {label}
        </label>
      ) : (
        <span className="w-[4.5rem] shrink-0 text-xs text-fg-subtle">{label}</span>
      )}
      <div className="flex min-w-0 flex-1 items-center">{children}</div>
    </div>
  );
}

const fieldClass = `h-7 w-full min-w-0 ${inputBaseClass} -ml-2 border-transparent bg-transparent px-2 text-ellipsis hover:border-border-strong focus:bg-surface-raised`;

export function SaveBar({ frameId, token }: { frameId: number; token: string }) {
  const [info, setInfo] = useState<SaveInfo | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<'save' | 'update' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const nameId = useId();
  const userId = useId();
  useReportHeight(ref);
  const armed = useVisibleGuard();
  const base = { frameId, token, slot: 'bar' as const };

  /** What the person typed here is kept when the bar refreshes (e.g. after the vault was unlocked). */
  const edited = useRef({ name: false, username: false });
  const load = useCallback(
    () =>
      rpc<SaveInfo>({ type: 'frame:saveInfo', ...base }).then(
        (next) => {
          setInfo(next);
          if (!edited.current.name) setName(next.name);
          if (!edited.current.username) setUsername(next.username);
        },
        (e) => setError(errorText(e)),
      ),
    [frameId, token], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => void load(), [load]);
  const locked = info?.decision === 'locked';
  // Once Save is pressed the bar no longer refreshes: the capture is gone and only the confirmation follows.
  const settled = useRef(false);
  useBackgroundMessages(token, { vaultChanged: () => !settled.current && void load() });
  usePoll(locked && !done, 2000, () => !settled.current && void load());

  const close = useCallback(() => void rpc({ type: 'frame:close', ...base }).catch(() => {}), [frameId, token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(close, SAVED_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [done, close]);

  const act = async (msg: object): Promise<{ done?: 'save' | 'update' | null } | null> => {
    setBusy(true);
    setError(null);
    try {
      return await rpc<{ done?: 'save' | 'update' | null }>({ ...msg, ...base });
    } catch (e) {
      setError(errorText(e));
      await load(); // e.g. the vault was unlocked or locked meanwhile
      setBusy(false);
      return null;
    }
  };
  const save = async () => {
    settled.current = true;
    const res = await act({ type: 'frame:save', categoryId: categoryId || null, name, username });
    if (res?.done) setDone(res.done);
    else settled.current = false;
  };
  const toggleReveal = async () => {
    if (password !== null) return setPassword(null);
    try {
      setPassword((await rpc<{ password: string }>({ type: 'frame:revealPending', ...base })).password);
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (!info) {
    return (
      <div ref={ref} className="flex min-h-16 items-center gap-2 rounded-xl border bg-surface-raised p-3 text-sm text-fg-muted">
        {error ?? <Spinner size={15} label={t.loading} />}
      </div>
    );
  }

  const title = (info.decision === 'update' ? t.updateTitle : info.decision === 'locked' ? t.lockedSaveTitle : t.saveTitle).replace('{host}', info.host);
  const shownName = name.trim() || info.name;

  if (done) {
    return (
      <div ref={ref} role="status" className="mp-rise flex items-center gap-3 rounded-xl border bg-surface-raised p-3 text-sm">
        <span aria-hidden className="mp-pop flex size-9 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-text">
          <Check size={18} strokeWidth={2.5} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{done === 'update' ? t.updatedNotice : t.savedNotice}</p>
          <p className="truncate text-ui text-fg-muted">{[shownName, username].filter(Boolean).join(' · ')}</p>
        </div>
        <IconButton label={t.close} onClick={close}>
          <X size={15} />
        </IconButton>
      </div>
    );
  }

  return (
    <form
      className="contents"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && armed && !locked) void save();
      }}
    >
      <div ref={ref} className="space-y-3 rounded-xl border bg-surface-raised p-3 text-sm" role="dialog" aria-label={title}>
        <div className="flex items-center gap-2">
          <LogoTile size={20} />
          <p className="min-w-0 flex-1 truncate font-semibold">{title}</p>
          <IconButton label={t.close} className="-my-1 -mr-1" onClick={() => void act({ type: 'frame:dismiss', never: false })}>
            <X size={15} />
          </IconButton>
        </div>

        {locked ? (
          <div className="flex items-start gap-3 rounded-card border bg-surface p-3">
            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-sunken text-fg-subtle">
              <Lock size={17} />
            </span>
            <div className="min-w-0">
              {username && <p className="truncate font-medium">{username}</p>}
              <p className="text-ui text-fg-muted">{t.lockedSaveBody}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-stretch overflow-hidden rounded-card border bg-surface">
            <div className="flex w-14 shrink-0 items-start justify-center border-r pt-3">
              <ItemAvatar name={shownName || '?'} seed={info.seed} size={32} />
            </div>
            <div className="min-w-0 flex-1 divide-y">
              <Row label={t.name} htmlFor={info.decision === 'save' ? nameId : undefined}>
                {info.decision === 'save' ? (
                  <input id={nameId} className={fieldClass} autoComplete="off" spellCheck={false} maxLength={200} value={name} onChange={(e) => ((edited.current.name = true), setName(e.target.value))} />
                ) : (
                  <span className="truncate font-medium">{info.name}</span>
                )}
              </Row>
              <Row label={t.username} htmlFor={info.decision === 'save' ? userId : undefined}>
                {info.decision === 'save' ? (
                  <input id={userId} className={fieldClass} autoComplete="off" spellCheck={false} maxLength={500} value={username} onChange={(e) => ((edited.current.username = true), setUsername(e.target.value))} />
                ) : (
                  <span className="truncate">{info.username || '—'}</span>
                )}
              </Row>
              <Row label={info.decision === 'update' ? t.newPassword : t.password}>
                <span data-testid="save-password" className="min-w-0 flex-1 py-1.5 text-ui">
                  {password === null ? <span className="font-mono tracking-widest text-fg-muted">••••••••••</span> : <PasswordText value={password} />}
                </span>
                <IconButton label={password === null ? t.showPassword : t.hidePassword} className="-mr-2 size-7" disabled={!armed} onClick={() => void toggleReveal()}>
                  {password === null ? <Eye size={15} /> : <EyeOff size={15} />}
                </IconButton>
              </Row>
            </div>
          </div>
        )}

        {info.decision === 'save' && info.categories.length > 0 && (
          <label className="flex items-center gap-2">
            <span className="w-[4.5rem] shrink-0 pl-1 text-xs text-fg-subtle">{t.category}</span>
            <Select size="sm" className="min-w-0 flex-1" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">{t.uncategorized}</option>
              {info.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>
        )}
        {error && <p className="rounded-control border border-danger-border bg-danger-soft px-2.5 py-1.5 text-ui text-danger-text">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {locked ? (
            <Button type="button" size="sm" disabled={busy || !armed} onClick={() => void rpc({ type: 'frame:openUnlock', ...base }).catch((e) => setError(errorText(e)))}>
              <Lock size={14} /> {t.unlock}
            </Button>
          ) : (
            <Button type="submit" size="sm" disabled={busy || !armed}>
              {busy ? <Spinner size={14} /> : null}
              {info.decision === 'update' ? t.update : t.save}
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void act({ type: 'frame:dismiss', never: false })}>
            {t.notNow}
          </Button>
          {info.decision === 'save' && (
            <button type="button" className="focus-ring ml-auto rounded px-1 text-xs text-fg-subtle underline-offset-2 hover:text-fg hover:underline disabled:opacity-55" disabled={busy || !armed} onClick={() => void act({ type: 'frame:dismiss', never: true })}>
              {t.never}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
