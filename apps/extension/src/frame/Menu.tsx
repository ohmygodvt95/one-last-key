import { ItemAvatar, Kbd, LogoTile, PasswordText, Spinner, cx } from '@my-password/ui';
import { Check, Copy, CreditCard, IdCard, Lock, LogIn, RefreshCw, Timer, TriangleAlert, WandSparkles, X } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FrameList } from '../background/content';
import { errorText, t } from '../i18n';
import { rpc } from '../shared/messages';
import { type MenuAction, type Option, initialMenuState, menuStep } from './menuState';
import { useBackgroundMessages, usePoll, useReportHeight } from './useFrame';
import { useVisibleGuard } from './useVisibleGuard';

/** How long the menu may stay unarmed before it says that something covers it. */
const BLOCKED_AFTER_MS = 1500;

function ModeIcon({ mode }: { mode: FrameList['mode'] }) {
  const Icon = mode === 'otp' ? Timer : mode === 'card' ? CreditCard : IdCard;
  return (
    <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent-text">
      <Icon size={16} />
    </span>
  );
}

/**
 * Copies from inside the menu frame (a click there is the user activation). The async clipboard API
 * can be refused by the page's permissions policy; the older copy command is the fallback.
 */
async function copyFromFrame(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const onCopy = (e: ClipboardEvent) => {
      e.clipboardData?.setData('text/plain', text);
      e.preventDefault();
    };
    const field = document.createElement('textarea');
    field.value = ' ';
    document.body.append(field);
    field.select();
    document.addEventListener('copy', onCopy);
    try {
      return document.execCommand('copy');
    } finally {
      document.removeEventListener('copy', onCopy);
      field.remove();
    }
  }
}

function Hint({ keys, children }: { keys: string[]; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1">
      {keys.map((k) => (
        <Kbd key={k}>{k}</Kbd>
      ))}
      <span>{children}</span>
    </span>
  );
}

export function Menu({ frameId, token }: { frameId: number; token: string }) {
  const [data, setData] = useState<FrameList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [state, setState] = useState(initialMenuState);
  const [nudged, setNudged] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useReportHeight(ref);
  const armed = useVisibleGuard();

  const load = useCallback(() => rpc<FrameList>({ type: 'frame:list', frameId, token }).then(setData, (e) => setError(errorText(e))), [frameId, token]);
  useEffect(() => void load(), [load]);
  const unlocked = data?.status === 'unlocked';
  // Unlocking happens in the extension's own popup; this menu then fills in by itself.
  usePoll(!!data && !unlocked, 2000, () => void load());

  const options = useMemo<Option[]>(() => {
    if (!data) return [];
    if (!unlocked) return [{ id: 'unlock', kind: 'unlock' }];
    const gen: Option[] = data.mode === 'signup' || data.canGenerate ? [generated === null ? { id: 'generate', kind: 'generate' } : { id: 'use', kind: 'use' }] : [];
    const items = data.items.map((i): Option => ({ id: i.id, kind: 'item', insecure: i.insecure }));
    // A sign-up form wants a new password first; a login form wants its saved logins first.
    return data.mode === 'signup' ? [...gen, ...items] : [...items, ...gen];
  }, [data, unlocked, generated]);

  const generate = async () => {
    try {
      setGenerated((await rpc<{ password: string }>({ type: 'frame:generate', frameId, token })).password);
      setCopied(false);
    } catch (e) {
      setError(errorText(e));
    }
  };
  const copy = async () => {
    if (generated === null) return;
    setError(null);
    if (!(await copyFromFrame(generated))) return setError(t.copyFailed);
    setCopied(true);
    // Like every copied secret: gone from the clipboard 30 seconds later.
    void rpc({ type: 'frame:copied', frameId, token }).catch(() => {});
  };
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const busy = useRef(false);
  const run = async (o: Option) => {
    if (busy.current) return; // a second Enter while the first is on its way
    busy.current = true;
    setError(null);
    try {
      if (o.kind === 'generate') await generate();
      else if (o.kind === 'use') await rpc({ type: 'frame:useGenerated', frameId, token, password: generated });
      else if (o.kind === 'unlock') await rpc({ type: 'frame:openUnlock', frameId, token });
      else await rpc({ type: data?.mode === 'profile' ? 'frame:fillProfile' : data?.mode === 'otp' ? 'frame:fillOtp' : data?.mode === 'card' ? 'frame:fillCard' : 'frame:fill', frameId, token, id: o.id });
    } catch (e) {
      setError(errorText(e));
    } finally {
      busy.current = false;
    }
  };

  // One set of rules for the mouse and for keys forwarded from the page (see menuState.ts).
  const live = useRef({ state, options, armed, run });
  live.current = { state, options, armed, run };
  const act = useCallback((action: MenuAction) => {
    const cur = live.current;
    const next = menuStep(cur.state, action, cur.options, cur.armed);
    live.current = { ...cur, state: next.state };
    setState(next.state);
    if (next.run) void cur.run(next.run);
  }, []);
  useEffect(() => act({ type: 'options' }), [options, act]);
  useBackgroundMessages(token, { key: (key) => act({ type: 'key', key }), vaultChanged: () => void load() });

  useEffect(() => {
    if (armed) {
      setNudged(false);
      setBlocked(false);
      return;
    }
    const timer = setTimeout(() => setBlocked(true), BLOCKED_AFTER_MS);
    return () => clearTimeout(timer);
  }, [armed]);
  useEffect(() => {
    ref.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [state.index]);

  const close = () => void rpc({ type: 'frame:close', frameId, token }).catch(() => {});
  const indexOf = (id: string) => options.findIndex((o) => o.id === id);
  const active = (id: string) => options[state.index]?.id === id;
  /** Props shared by every option button: highlighted like a selected row, inert until armed. */
  const option = (id: string) => ({
    'data-active': active(id),
    disabled: !armed,
    onClick: () => act({ type: 'activate', index: indexOf(id) }),
    onMouseMove: () => !active(id) && act({ type: 'hover', index: indexOf(id) }),
  });
  const enterLabel = !unlocked ? t.hintOpen : options[state.index]?.kind === 'generate' ? t.hintGenerate : options[state.index]?.kind === 'use' ? t.hintUse : t.hintFill;

  const generatePanel = (where: 'top' | 'bottom') => (
    <div className={where === 'top' ? 'border-b p-1.5' : 'border-t p-1.5'}>
      {generated === null ? (
        <button
          type="button"
          {...option('generate')}
          className="flex h-row w-full items-center gap-3 rounded-control px-2 text-left disabled:pointer-events-none disabled:opacity-60 data-[active=true]:bg-accent-soft"
        >
          <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent-text">
            <WandSparkles size={16} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{t.generateStrong}</span>
            <span aria-hidden className="block truncate text-xs text-fg-subtle">{t.generateStrongHint}</span>
          </span>
        </button>
      ) : (
        <div className="space-y-2 p-1.5">
          <div data-testid="inpage-generated" className="rounded-control border bg-surface-sunken px-2.5 py-2 text-ui leading-5">
            <PasswordText value={generated} />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              {...option('use')}
              className={cx(
                'flex h-8 flex-1 items-center justify-center gap-2 rounded-control bg-primary px-3 text-ui font-medium text-on-primary hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-60',
                active('use') && armed && 'ring-2 ring-ring ring-offset-2 ring-offset-surface-raised',
              )}
            >
              {t.useThis}
            </button>
            <button
              type="button"
              aria-label={copied ? t.copied : t.copyPassword}
              title={copied ? t.copied : t.copyPassword}
              disabled={!armed}
              className={cx('focus-ring flex size-8 items-center justify-center rounded-control border border-border-strong hover:bg-surface-hover hover:text-fg disabled:pointer-events-none disabled:opacity-60', copied ? 'text-success-text' : 'text-fg-muted')}
              onClick={() => void copy()}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
            <button type="button" aria-label={t.regenerate} title={t.regenerate} className="focus-ring flex size-8 items-center justify-center rounded-control border border-border-strong text-fg-muted hover:bg-surface-hover hover:text-fg" onClick={() => void generate()}>
              <RefreshCw size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div
      ref={ref}
      className="relative overflow-hidden rounded-xl border bg-surface-raised text-sm text-fg"
      // A press that came too early is not lost silently: the footer says to try again.
      onPointerDownCapture={() => !armed && setNudged(true)}
    >
      {!armed && <div aria-hidden className={cx('mp-arming absolute inset-x-0 top-0 h-0.5 origin-left', blocked ? 'bg-warning' : 'bg-accent')} />}
      <div className="flex h-10 items-center gap-2 border-b pr-1.5 pl-3">
        <LogoTile size={18} />
        <span className="min-w-0 flex-1 truncate text-ui font-medium text-fg-muted">{data?.host ?? t.appName}</span>
        <button type="button" aria-label={t.close} title={t.close} className="focus-ring flex size-7 items-center justify-center rounded-control text-fg-subtle hover:bg-surface-hover hover:text-fg" onClick={close}>
          <X size={15} />
        </button>
      </div>

      {error && <p className="border-b bg-danger-soft px-3 py-2 text-ui text-danger-text">{error}</p>}
      {!data && !error && (
        <div aria-hidden className="space-y-px p-1.5">
          {[0, 1].map((i) => (
            <div key={i} className="flex h-row items-center gap-3 px-2">
              <div className="size-8 animate-skeleton rounded-control bg-surface-hover" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-2/5 animate-skeleton rounded-control bg-surface-hover" />
                <div className="h-2.5 w-3/5 animate-skeleton rounded-control bg-surface-hover" />
              </div>
            </div>
          ))}
        </div>
      )}

      {data && !unlocked && (
        <div className="p-3">
          <div className="flex items-start gap-3">
            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-sunken text-fg-subtle">
              <Lock size={17} />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">{data.status === 'locked' ? t.menuLocked : t.menuSignedOut}</p>
              <p className="mt-0.5 text-ui text-fg-muted">{data.status === 'locked' ? t.menuLockedBody : t.menuSignedOutBody}</p>
            </div>
          </div>
          <button
            type="button"
            {...option('unlock')}
            className={cx(
              'mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-control bg-primary px-3 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-60',
              active('unlock') && armed && 'ring-2 ring-ring ring-offset-2 ring-offset-surface-raised',
            )}
          >
            {data.status === 'locked' ? <Lock size={15} /> : <LogIn size={15} />}
            {data.status === 'locked' ? t.unlock : t.openExtension}
          </button>
        </div>
      )}

      {unlocked && data.mode === 'signup' && generatePanel('top')}

      {unlocked && (data.items.length > 0 || data.mode !== 'signup') && (
        <ul className={cx('max-h-64 space-y-px overflow-y-auto p-1.5 transition-opacity duration-150', !armed && 'opacity-60')}>
          {data.items.length === 0 && <li className="px-2 py-3 text-ui text-fg-muted">{data.mode === 'profile' ? t.noProfiles : data.mode === 'otp' ? t.noTotp : data.mode === 'card' ? t.noCards : t.noMatches}</li>}
          {data.items.map((i) => (
            <li key={i.id}>
              <button type="button" {...option(i.id)} className="flex h-row w-full scroll-my-1.5 items-center gap-3 rounded-control px-2 text-left disabled:pointer-events-none data-[active=true]:bg-accent-soft">
                {data.mode === 'otp' || data.mode === 'profile' || data.mode === 'card' ? <ModeIcon mode={data.mode} /> : <ItemAvatar name={i.name || '?'} seed={i.seed || i.name} size={32} />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate leading-5 font-medium">{i.name}</span>
                  <span className="block truncate text-xs leading-4 text-fg-subtle">{i.username || '—'}</span>
                </span>
                {i.insecure && <TriangleAlert size={15} className="shrink-0 text-warning" aria-label={t.insecure} />}
              </button>
              {state.confirmId === i.id && (
                <p role="alert" className="mx-2 mt-1 mb-1.5 rounded-control border border-warning-border bg-warning-soft px-2.5 py-1.5 text-xs text-warning-text">
                  {data.mode === 'card' ? t.insecureCardConfirm : t.insecureConfirm}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {unlocked && data.mode !== 'signup' && data.canGenerate && generatePanel('bottom')}

      {data && (
        // One fixed height for every state: arming must not resize the frame.
        <div aria-live="polite" className="flex h-8 items-center gap-3 overflow-hidden border-t bg-surface px-3 text-2xs whitespace-nowrap text-fg-subtle">
          {armed ? (
            <>
              {options.length > 1 && <Hint keys={['↑', '↓']}>{t.hintMove}</Hint>}
              {options.length > 0 && <Hint keys={['↵']}>{enterLabel}</Hint>}
              <span className="ml-auto">
                <Hint keys={['Esc']}>{t.hintClose}</Hint>
              </span>
            </>
          ) : blocked ? (
            <span className="flex min-w-0 items-center gap-1.5 text-warning-text" title={t.armingBlocked}>
              <TriangleAlert size={13} className="shrink-0" />
              <span className="truncate">{t.armingBlocked}</span>
            </span>
          ) : (
            <span className={cx('flex items-center gap-1.5', nudged && 'font-medium text-accent-text')}>
              <Spinner size={12} />
              {nudged ? t.armingNudge : t.arming}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
