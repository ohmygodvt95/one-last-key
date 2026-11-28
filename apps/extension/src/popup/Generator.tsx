import { type GeneratorOptions, LENGTH_MIN, WORDS_MAX, WORDS_MIN, clampGeneratorOptions, estimateEntropyBits, generate } from '@my-password/core';
import { Button, Skeleton, Tooltip, cx } from '@my-password/ui';
import { Check, Copy, MousePointerClick, Plus, RefreshCw } from 'lucide-react';
import { type CSSProperties, useEffect, useId, useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import { rpc } from '../shared/messages';
import { type GeneratorDeps, loadGeneratorOptions, parkGeneratorOptions, saveGeneratorChoice } from './generatorSettings';

// Longer passwords are possible in the web vault; the popup slider stays usable at this range.
const SLIDER_MAX = 64;
/** Dragging a slider changes the options many times; the vault is written once it settles. */
const SAVE_AFTER_MS = 600;

// The settings live in the vault's settings item (see generatorSettings.ts).
const deps: GeneratorDeps = {
  storage: {
    getItem: (k) => localStorage.getItem(k),
    setItem: (k, v) => localStorage.setItem(k, v),
    removeItem: (k) => localStorage.removeItem(k),
  },
  fetchVault: () => rpc<GeneratorOptions>({ type: 'generatorOptions' }),
  saveVault: async (options) => void (await rpc({ type: 'setGeneratorOptions', options })),
};

function Chip({ label, title, on, disabled, onChange }: { label: string; title: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <Tooltip label={title} side="top">
      <button
        type="button"
        aria-pressed={on}
        aria-label={title}
        disabled={disabled}
        onClick={() => onChange(!on)}
        className={cx(
          'flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border font-mono text-ui disabled:cursor-not-allowed',
          on
            ? 'border-accent bg-accent-soft text-accent-text'
            : 'border-border text-fg-subtle hover:border-border-strong hover:text-fg',
        )}
      >
        <span aria-hidden className={cx('size-1.5 rounded-full transition-colors', on ? 'bg-accent' : 'bg-border-strong')} />
        {label}
      </button>
    </Tooltip>
  );
}

function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const id = useId();
  const shown = Math.min(value, max);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-ui text-fg-muted">
          {label}
        </label>
        <output htmlFor={id} className="text-sm font-semibold tabular-nums">
          {value}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={shown}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mp-range mt-1 block w-full"
        style={{ '--p': `${((shown - min) / (max - min)) * 100}%` } as CSSProperties}
      />
    </div>
  );
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-3 py-1 text-left active:!scale-100">
      <span className="text-ui text-fg-muted">{label}</span>
      <span className={cx('relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-accent' : 'bg-border-strong')}>
        <span className={cx('absolute top-0.5 left-0.5 size-4 rounded-full bg-surface-raised shadow transition-transform duration-200 ease-out', checked && 'translate-x-4')} />
      </span>
    </button>
  );
}

const charClass = (ch: string) => (/[0-9]/.test(ch) ? 'text-accent-text' : /[A-Za-z]/.test(ch) ? undefined : 'text-fg-subtle');
const LEVEL_BAR = ['bg-danger', 'bg-warning', 'bg-success', 'bg-success'];
const LEVEL_TEXT = ['text-danger-text', 'text-warning-text', 'text-success-text', 'text-success-text'];

export function Generator({
  canFill,
  onCopy,
  onSave,
  onFilled,
  onError,
}: {
  /** A web page is open behind the popup. */
  canFill: boolean;
  onCopy: (password: string) => Promise<void>;
  onSave: (password: string) => void;
  onFilled: () => void;
  onError: (e: unknown) => void;
}) {
  const [opts, setOpts] = useState<GeneratorOptions | null>(null);
  const [nonce, setNonce] = useState(0);
  const [copied, setCopied] = useState(false);
  const saving = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    void loadGeneratorOptions(deps).then((o) => alive && setOpts((cur) => cur ?? o));
    return () => {
      alive = false;
    };
  }, []);

  const key = JSON.stringify(opts);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const password = useMemo(() => (opts ? generate(clampGeneratorOptions(opts)) : ''), [key, nonce]);
  if (!opts) {
    return (
      <div aria-busy="true" aria-label={t.loading} className="space-y-3.5">
        <Skeleton className="h-[7.25rem] !rounded-card" />
        <Skeleton className="h-10" />
        <Skeleton className="h-8" />
        <Skeleton className="h-16" />
      </div>
    );
  }

  const bits = estimateEntropyBits(opts);
  const level = bits < 50 ? 0 : bits < 80 ? 1 : bits < 110 ? 2 : 3;
  const set = (next: GeneratorOptions) => {
    const o = clampGeneratorOptions(next);
    setCopied(false);
    setOpts(o);
    // Parked at once (the popup may close any moment), written to the vault when the changes settle.
    parkGeneratorOptions(deps, o);
    if (saving.current) clearTimeout(saving.current);
    saving.current = setTimeout(() => void saveGeneratorChoice(deps, o), SAVE_AFTER_MS);
  };
  const fill = async () => {
    try {
      await rpc({ type: 'fillGenerated', password });
      onFilled();
    } catch (e) {
      onError(e);
    }
  };
  const c = opts.chars;
  const w = opts.words;
  const setChars = (p: Partial<GeneratorOptions['chars']>) => set({ ...opts, chars: { ...c, ...p } });
  const setWords = (p: Partial<GeneratorOptions['words']>) => set({ ...opts, words: { ...w, ...p } });
  const last = (on: boolean) => on && [c.upper, c.lower, c.digits, c.symbols].filter(Boolean).length === 1;
  const copy = () =>
    void onCopy(password).then(
      () => setCopied(true),
      () => setCopied(false),
    );

  const fillButton = (
    <Button variant="secondary" className="shrink-0 px-2.5" disabled={!canFill} onClick={() => void fill()}>
      <MousePointerClick size={15} className="shrink-0" />
      {t.fillPage}
    </Button>
  );
  return (
    <div className="mp-rise space-y-3.5" data-testid="popup-generator">
      <div className="relative overflow-hidden rounded-card border bg-surface-sunken">
        <div className="flex items-start gap-1 p-3.5 pb-2">
          <div data-testid="generated-password" aria-live="polite" aria-label={password} className="min-h-[3.25rem] min-w-0 flex-1 font-mono text-base leading-relaxed font-medium tracking-wide break-all select-all">
            {[...password].map((ch, i) => (
              <span key={`${nonce}-${key}-${i}`} aria-hidden className={cx('mp-char', charClass(ch))} style={{ animationDelay: `${Math.min(i * 9, 260)}ms` }}>
                {ch}
              </span>
            ))}
          </div>
          <Tooltip label={t.regenerate} side="left">
            <button
              type="button"
              aria-label={t.regenerate}
              onClick={() => (setNonce((n) => n + 1), setCopied(false))}
              className="-mt-1 -mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-full text-fg-subtle hover:bg-surface-hover hover:text-fg"
            >
              <RefreshCw key={nonce} size={15} className={nonce ? 'mp-spin-once' : undefined} />
            </button>
          </Tooltip>
        </div>
        <div className="flex items-center justify-between px-3.5 pb-2.5 text-xs">
          <span className={cx('font-medium transition-colors', LEVEL_TEXT[level])}>{t.strengthLevels[level]}</span>
          <span className="text-fg-subtle tabular-nums">{`${Math.round(bits)} bit`}</span>
        </div>
        <div className="h-[3px] bg-surface-sunken" aria-hidden>
          <div className={cx('h-full rounded-r-full transition-[width,background-color] duration-500 ease-out', LEVEL_BAR[level])} style={{ width: `${Math.min(100, (bits / 128) * 100)}%` }} />
        </div>
      </div>

      <div className="flex gap-1.5">
        <Button className="min-w-0 flex-1 px-2.5" onClick={copy}>
          <span key={String(copied)} className="mp-pop inline-flex">
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </span>
          <span className="truncate">{copied ? t.copied : t.copy}</span>
        </Button>
        {canFill ? (
          fillButton
        ) : (
          // A disabled button takes no pointer events, so the reason hangs on a wrapper.
          <Tooltip label={t.errors.no_page} side="top">
            <span className="flex shrink-0">{fillButton}</span>
          </Tooltip>
        )}
        <Tooltip label={t.saveAsLogin} side="top" align="end">
          <Button variant="secondary" onClick={() => onSave(password)} aria-label={t.saveAsLogin} className="shrink-0 px-2.5">
            <Plus size={15} />
          </Button>
        </Tooltip>
      </div>

      <div role="radiogroup" aria-label={t.generate} className="relative grid grid-cols-2 rounded-lg bg-surface-sunken p-0.5">
        <span
          aria-hidden
          className={cx('absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-surface-raised shadow-raised transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]', opts.mode === 'words' && 'translate-x-full')}
        />
        {(
          [
            ['chars', t.modeChars],
            ['words', t.modeWords],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={opts.mode === mode}
            onClick={() => set({ ...opts, mode })}
            className={cx('relative rounded-md py-1.5 text-ui font-medium active:!scale-100', opts.mode === mode ? 'text-fg' : 'text-fg-subtle hover:text-fg')}
          >
            {label}
          </button>
        ))}
      </div>

      {opts.mode === 'chars' ? (
        <div key="chars" className="mp-fade space-y-3">
          <Slider label={t.length} value={c.length} min={LENGTH_MIN} max={SLIDER_MAX} onChange={(length) => setChars({ length })} />
          <div className="flex gap-1.5">
            <Chip label="A-Z" title={t.upper} on={c.upper} disabled={last(c.upper)} onChange={(upper) => setChars({ upper })} />
            <Chip label="a-z" title={t.lower} on={c.lower} disabled={last(c.lower)} onChange={(lower) => setChars({ lower })} />
            <Chip label="0-9" title={t.digits} on={c.digits} disabled={last(c.digits)} onChange={(digits) => setChars({ digits })} />
            <Chip label="!@#" title={t.symbols} on={c.symbols} disabled={last(c.symbols)} onChange={(symbols) => setChars({ symbols })} />
          </div>
          <Switch label={t.avoidAmbiguous} checked={c.avoidAmbiguous} onChange={(avoidAmbiguous) => setChars({ avoidAmbiguous })} />
        </div>
      ) : (
        <div key="words" className="mp-fade space-y-2">
          <Slider label={t.wordCount} value={w.words} min={WORDS_MIN} max={WORDS_MAX} onChange={(words) => setWords({ words })} />
          <Switch label={t.capitalize} checked={w.capitalize} onChange={(capitalize) => setWords({ capitalize })} />
          <Switch label={t.includeNumber} checked={w.includeNumber} onChange={(includeNumber) => setWords({ includeNumber })} />
        </div>
      )}
    </div>
  );
}
