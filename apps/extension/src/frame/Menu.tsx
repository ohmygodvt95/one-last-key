import { ItemAvatar, Kbd, LogoTile, PasswordText, Spinner, cx } from '@my-password/ui';
import type { GeneratorOptions } from '@my-password/core';
import { Check, Copy, CreditCard, IdCard, Lock, LogIn, RefreshCw, SlidersHorizontal, Timer, TriangleAlert, WandSparkles, X } from 'lucide-react';
import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FrameList } from '../background/content';
import { errorText, t } from '../i18n';
import { rpc } from '../shared/messages';
import { GeneratorOptionsPanel } from './GeneratorOptions';
import { type MenuAction, type Option, initialMenuState, menuOptions, menuStep } from './menuState';
import { useBackgroundMessages, usePoll, useReportHeight } from './useFrame';
import { useVisibleGuard } from './useVisibleGuard';

/** How long the menu may stay unarmed before it says that something covers it. */
const BLOCKED_AFTER_MS = 1500;
/** Dragging a slider changes the options many times; the vault is written once it settles. */
const SAVE_OPTIONS_AFTER_MS = 600;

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
  /** The generator settings, once the person opened them here; until then the vault's own apply. */
  const [genOptions, setGenOptions] = useState<GeneratorOptions | null>(null);
  const [showOptions, setShowOptions] = useState(false);
  const savingOptions = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingOptions = useRef<GeneratorOptions | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState(initialMenuState);
  const [nudged, setNudged] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useReportHeight(ref);
  const armed = useVisibleGuard();

  const load = useCallback(() => rpc<FrameList>({ type: 'frame:list', frameId, token }).then(setData, (e) => setError(errorText(e))), [frameId, token]);
  useEffect(() => void load(), [load]);
  const unlocked = data?.status === 'unlocked';
  // The vault may also be unlocked in the extension's own popup; this menu then fills in by itself.
  usePoll(!!data && !unlocked, 2000, () => void load());

  const options = useMemo<Option[]>(() => menuOptions(data, generated !== null), [data, generated]);

  const generate = async (withOptions: GeneratorOptions | null = genOptions) => {
    try {
      setGenerated((await rpc<{ password: string }>({ type: 'frame:generate', frameId, token, ...(withOptions ? { options: withOptions } : {}) })).password);
      setCopied(false);
    } catch (e) {
      setError(errorText(e));
    }
  };
  const toggleOptions = async () => {
    setShowOptions((v) => !v);
    if (genOptions) return;
    try {
      setGenOptions(await rpc<GeneratorOptions>({ type: 'frame:generatorOptions', frameId, token }));
    } catch (e) {
      setShowOptions(false);
      setError(errorText(e));
    }
  };
  /** Writes a choice that is still waiting for the changes to settle; the menu may be gone a moment later. */
  const flushOptions = async () => {
    if (!savingOptions.current) return;
    clearTimeout(savingOptions.current);
    savingOptions.current = null;
    // Offline the choice still applied here; it just is not remembered.
    await rpc({ type: 'frame:setGeneratorOptions', frameId, token, options: pendingOptions.current }).catch(() => {});
  };
  /** A changed setting shows a new password at once and is kept in the vault, for every other surface too. */
  const changeOptions = (next: GeneratorOptions) => {
    setGenOptions(next);
    void generate(next);
    pendingOptions.current = next;
    if (savingOptions.current) clearTimeout(savingOptions.current);
    savingOptions.current = setTimeout(() => void flushOptions(), SAVE_OPTIONS_AFTER_MS);
  };
  const unlock = async (e: FormEvent) => {
    e.preventDefault();
    const field = passwordRef.current;
    if (!field?.value || unlocking) return;
    setUnlocking(true);
    setError(null);
    try {
      await rpc({ type: 'frame:unlock', frameId, token, password: field.value });
      await load();
    } catch (err) {
      setError(errorText(err));
      field.select();
    } finally {
      setUnlocking(false);
    }
  };
  /** Keys reach this frame only once the page frame moved the focus into it. */
  const focusPassword = async () => {
    await rpc({ type: 'frame:focus', frameId, token });
    passwordRef.current?.focus();
  };
  const copy = async () => {
    if (generated === null) return;
    setError(null);
    if (!(await copyFromFrame(generated))) return setError(t.copyFailed);
    setCopied(true);
    void flushOptions();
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
      else if (o.kind === 'use') {
        await flushOptions(); // using the password closes this menu
        await rpc({ type: 'frame:useGenerated', frameId, token, password: generated });
      }
      else if (o.kind === 'password') await focusPassword();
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

  const flush = useRef(flushOptions);
  flush.current = flushOptions;
  const close = useCallback(() => void flush.current().then(() => rpc({ type: 'frame:close', frameId, token })).catch(() => {}), [frameId, token]);
  // Once the focus is in here (the master password was typed), the page no longer sees the keys to forward.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        return close();
      }
      // A field or a button under the keyboard handles its own keys.
      if ((e.target as Element | null)?.closest?.('input, button')) return;
      const key = e.key === 'ArrowDown' ? 'down' : e.key === 'ArrowUp' ? 'up' : e.key === 'Enter' ? 'enter' : null;
      if (!key) return;
      e.preventDefault();
      act({ type: 'key', key });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [act, close]);
  const indexOf = (id: string) => options.findIndex((o) => o.id === id);
  const active = (id: string) => options[state.index]?.id === id;
  /** Props shared by every option button: highlighted like a selected row, inert until armed. */
  const option = (id: string) => ({
    'data-active': active(id),
    disabled: !armed,
    onClick: () => act({ type: 'activate', index: indexOf(id) }),
    onMouseMove: () => !active(id) && act({ type: 'hover', index: indexOf(id) }),
  });
  const enterLabel = data?.status === 'locked' ? t.hintUnlock : !unlocked ? t.hintOpen : options[state.index]?.kind === 'generate' ? t.hintGenerate : options[state.index]?.kind === 'use' ? t.hintUse : t.hintFill;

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
            <button
              type="button"
              aria-label={t.generatorOptions}
              title={t.generatorOptions}
              aria-expanded={showOptions}
              className={cx('focus-ring flex size-8 items-center justify-center rounded-control border border-border-strong hover:bg-surface-hover hover:text-fg', showOptions ? 'bg-accent-soft text-accent-text' : 'text-fg-muted')}
              onClick={() => void toggleOptions()}
            >
              <SlidersHorizontal size={14} />
            </button>
          </div>
          {showOptions && genOptions && <GeneratorOptionsPanel value={genOptions} onChange={changeOptions} />}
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
          {data.status === 'locked' ? (
            <>
              <form className="mt-3 flex items-center gap-1.5" onSubmit={(e) => void unlock(e)}>
                <input
                  ref={passwordRef}
                  type="password"
                  data-testid="inpage-master-password"
                  aria-label={t.masterPassword}
                  placeholder={t.masterPassword}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={unlocking}
                  className={cx(
                    'h-9 min-w-0 flex-1 rounded-control border border-border-strong bg-surface px-2.5 text-sm outline-none placeholder:text-fg-subtle focus:border-accent',
                    active('password') && armed && 'ring-2 ring-ring ring-offset-2 ring-offset-surface-raised',
                  )}
                />
                <button type="submit" disabled={unlocking} className="focus-ring flex h-9 shrink-0 items-center justify-center gap-2 rounded-control bg-primary px-3 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60">
                  {unlocking ? <Spinner size={14} /> : <Lock size={15} />}
                  {unlocking ? t.unlocking : t.unlock}
                </button>
              </form>
              <button type="button" className="focus-ring mt-2 rounded text-xs text-fg-subtle underline underline-offset-2 hover:text-fg" onClick={() => void rpc({ type: 'frame:openUnlock', frameId, token }).catch((e) => setError(errorText(e)))}>
                {t.menuUnlockElsewhere}
              </button>
            </>
          ) : (
            <button
              type="button"
              {...option('unlock')}
              className={cx(
                'mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-control bg-primary px-3 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-60',
                active('unlock') && armed && 'ring-2 ring-ring ring-offset-2 ring-offset-surface-raised',
              )}
            >
              <LogIn size={15} />
              {t.openExtension}
            </button>
          )}
        </div>
      )}

      {unlocked && data.mode === 'signup' && generatePanel('top')}

      {unlocked && (data.items.length > 0 || data.mode !== 'signup') && (
        <ul className={cx('space-y-px overflow-y-auto p-1.5 transition-opacity duration-150', showOptions && generated !== null ? 'max-h-24' : 'max-h-64', !armed && 'opacity-60')}>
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
