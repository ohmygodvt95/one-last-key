import { DEFAULT_GENERATOR, type GeneratorOptions, LENGTH_MIN, WORDS_MAX, WORDS_MIN, clampGeneratorOptions, estimateEntropyBits, generate, normalizeGenerator } from '@my-password/core';
import { Button, cx } from '@my-password/ui';
import { Check, Copy, Plus, RefreshCw } from 'lucide-react';
import { type CSSProperties, useEffect, useId, useMemo, useState } from 'react';
import { t } from '../i18n';
import { rpc } from '../shared/messages';

// The popup keeps its own tweaks; until the first change it follows the generator settings of the vault.
const STORAGE_KEY = 'mp.generator';
// Longer passwords are possible in the web vault; the popup slider stays usable at this range.
const SLIDER_MAX = 64;

function readSaved(): GeneratorOptions | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? clampGeneratorOptions(normalizeGenerator(JSON.parse(raw))) : null;
  } catch {
    return null;
  }
}

function Chip({ label, title, on, disabled, onChange }: { label: string; title: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={title}
      title={title}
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

export function Generator({ onCopy, onSave }: { onCopy: (password: string) => Promise<void>; onSave: (password: string) => void }) {
  const [opts, setOpts] = useState<GeneratorOptions | null>(readSaved);
  const [nonce, setNonce] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (opts) return;
    let alive = true;
    rpc<GeneratorOptions>({ type: 'generatorOptions' })
      .then((o) => clampGeneratorOptions(normalizeGenerator(o)))
      .catch(() => DEFAULT_GENERATOR)
      .then((o) => alive && setOpts((cur) => cur ?? o));
    return () => {
      alive = false;
    };
  }, [opts]);

  const key = JSON.stringify(opts);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const password = useMemo(() => (opts ? generate(clampGeneratorOptions(opts)) : ''), [key, nonce]);
  if (!opts) return <p className="p-1 text-sm text-fg-subtle">{t.loading}</p>;

  const bits = estimateEntropyBits(opts);
  const level = bits < 50 ? 0 : bits < 80 ? 1 : bits < 110 ? 2 : 3;
  const set = (next: GeneratorOptions) => {
    const o = clampGeneratorOptions(next);
    setCopied(false);
    setOpts(o);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(o));
    } catch {
      // Not remembered; the options still apply while the popup is open.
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

  return (
    <div className="mp-rise space-y-3.5" data-testid="popup-generator">
      <div className="relative overflow-hidden rounded-xl border border-border bg-surface-sunken">
        <div className="flex items-start gap-1 p-3.5 pb-2">
          <div data-testid="generated-password" aria-live="polite" aria-label={password} className="min-h-[3.25rem] min-w-0 flex-1 font-mono text-base leading-relaxed font-medium tracking-wide break-all select-all">
            {[...password].map((ch, i) => (
              <span key={`${nonce}-${key}-${i}`} aria-hidden className={cx('mp-char', charClass(ch))} style={{ animationDelay: `${Math.min(i * 9, 260)}ms` }}>
                {ch}
              </span>
            ))}
          </div>
          <button
            type="button"
            aria-label={t.regenerate}
            title={t.regenerate}
            onClick={() => (setNonce((n) => n + 1), setCopied(false))}
            className="-mt-1 -mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-full text-fg-subtle hover:bg-surface-hover hover:text-fg"
          >
            <RefreshCw key={nonce} size={15} className={nonce ? 'mp-spin-once' : undefined} />
          </button>
        </div>
        <div className="flex items-center justify-between px-3.5 pb-2.5 text-xs">
          <span className={cx('font-medium transition-colors', LEVEL_TEXT[level])}>{t.strengthLevels[level]}</span>
          <span className="text-fg-subtle tabular-nums">{`${Math.round(bits)} bit`}</span>
        </div>
        <div className="h-[3px] bg-surface-sunken" aria-hidden>
          <div className={cx('h-full rounded-r-full transition-[width,background-color] duration-500 ease-out', LEVEL_BAR[level])} style={{ width: `${Math.min(100, (bits / 128) * 100)}%` }} />
        </div>
      </div>

      <div className="flex gap-2">
        <Button className="flex-1" onClick={copy}>
          <span key={String(copied)} className="mp-pop inline-flex">
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </span>
          {copied ? t.copied : t.copy}
        </Button>
        <Button variant="secondary" onClick={() => onSave(password)} title={t.saveAsLogin} aria-label={t.saveAsLogin} className="px-3">
          <Plus size={15} />
        </Button>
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
