import { type GeneratorOptions, LENGTH_MIN, WORDS_MAX, WORDS_MIN, clampGeneratorOptions } from '@my-password/core';
import { cx } from '@my-password/ui';
import { type CSSProperties, useId } from 'react';
import { t } from '../i18n';

// As in the popup: longer passwords are possible in the web vault, the slider stays usable at this range.
const SLIDER_MAX = 64;

function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const id = useId();
  const shown = Math.min(value, max);
  return (
    <div className="flex items-center gap-2.5">
      <label htmlFor={id} className="shrink-0 text-fg-muted">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={shown}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mp-range block min-w-0 flex-1"
        style={{ '--p': `${((shown - min) / (max - min)) * 100}%` } as CSSProperties}
      />
      <output htmlFor={id} className="w-6 shrink-0 text-right font-semibold tabular-nums">
        {value}
      </output>
    </div>
  );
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
        'focus-ring flex h-7 flex-1 items-center justify-center rounded-control border font-mono text-xs disabled:cursor-not-allowed',
        on ? 'border-accent bg-accent-soft text-accent-text' : 'border-border text-fg-subtle hover:border-border-strong hover:text-fg',
      )}
    >
      {label}
    </button>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-fg-muted">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-3.5 accent-[var(--olk-accent)]" />
      {label}
    </label>
  );
}

/** The generator settings, small enough for the in-page menu. The same choices as the popup's Generator tab. */
export function GeneratorOptionsPanel({ value, onChange }: { value: GeneratorOptions; onChange: (next: GeneratorOptions) => void }) {
  const set = (next: GeneratorOptions) => onChange(clampGeneratorOptions(next));
  const c = value.chars;
  const w = value.words;
  const setChars = (p: Partial<GeneratorOptions['chars']>) => set({ ...value, chars: { ...c, ...p } });
  const setWords = (p: Partial<GeneratorOptions['words']>) => set({ ...value, words: { ...w, ...p } });
  // The last character class that is still on cannot be switched off.
  const last = (on: boolean) => on && [c.upper, c.lower, c.digits, c.symbols].filter(Boolean).length === 1;
  return (
    <div data-testid="inpage-generator-options" className="space-y-2 rounded-control border p-2 text-xs">
      <div role="radiogroup" aria-label={t.generate} className="grid grid-cols-2 gap-0.5 rounded-control bg-surface-sunken p-0.5">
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
            aria-checked={value.mode === mode}
            onClick={() => set({ ...value, mode })}
            className={cx('focus-ring rounded-md py-1 font-medium', value.mode === mode ? 'bg-surface-raised text-fg shadow-raised' : 'text-fg-subtle hover:text-fg')}
          >
            {label}
          </button>
        ))}
      </div>
      {value.mode === 'chars' ? (
        <>
          <Slider label={t.length} value={c.length} min={LENGTH_MIN} max={SLIDER_MAX} onChange={(length) => setChars({ length })} />
          <div className="flex gap-1">
            <Chip label="A-Z" title={t.upper} on={c.upper} disabled={last(c.upper)} onChange={(upper) => setChars({ upper })} />
            <Chip label="a-z" title={t.lower} on={c.lower} disabled={last(c.lower)} onChange={(lower) => setChars({ lower })} />
            <Chip label="0-9" title={t.digits} on={c.digits} disabled={last(c.digits)} onChange={(digits) => setChars({ digits })} />
            <Chip label="!@#" title={t.symbols} on={c.symbols} disabled={last(c.symbols)} onChange={(symbols) => setChars({ symbols })} />
          </div>
          <Check label={t.avoidAmbiguous} checked={c.avoidAmbiguous} onChange={(avoidAmbiguous) => setChars({ avoidAmbiguous })} />
        </>
      ) : (
        <>
          <Slider label={t.wordCount} value={w.words} min={WORDS_MIN} max={WORDS_MAX} onChange={(words) => setWords({ words })} />
          <Check label={t.capitalize} checked={w.capitalize} onChange={(capitalize) => setWords({ capitalize })} />
          <Check label={t.includeNumber} checked={w.includeNumber} onChange={(includeNumber) => setWords({ includeNumber })} />
        </>
      )}
    </div>
  );
}
