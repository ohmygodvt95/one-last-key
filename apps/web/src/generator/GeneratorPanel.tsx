import { type GeneratorOptions, LENGTH_MAX, LENGTH_MIN, WORDS_MAX, WORDS_MIN, clampGeneratorOptions, estimateEntropyBits, generate } from '@my-password/core';
import { Switch, ToggleGroup } from 'radix-ui';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { type ReactNode, useId, useMemo, useState } from 'react';
import { copySecret } from '../clipboard';
import { Button, IconButton, cx, inputBaseClass } from '../components/ui';
import { useT } from '../i18n';

function Toggle({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <label htmlFor={id} className={cx('text-sm', disabled ? 'text-zinc-400' : 'text-zinc-700 dark:text-zinc-300')}>
        {label}
      </label>
      <Switch.Root
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        className="relative h-5 w-9 shrink-0 rounded-full bg-zinc-300 transition-colors disabled:cursor-not-allowed disabled:opacity-60 data-[state=checked]:bg-accent-600 dark:bg-zinc-700"
      >
        <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[18px]" />
      </Switch.Root>
    </div>
  );
}

function NumberRow({ label, value, min, max, disabled, onChange, slider }: { label: string; value: number; min: number; max: number; disabled?: boolean; onChange: (n: number) => void; slider?: boolean }) {
  const id = useId();
  // While focused, show what is being typed ("1" on the way to "16") and only
  // apply values inside [min, max]; correct the rest when focus leaves.
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (text: string) => {
    const n = Math.floor(Number(text));
    if (text.trim() !== '' && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
    setDraft(null);
  };
  return (
    <div className="flex items-center gap-3 py-1.5">
      <label htmlFor={id} className={cx('min-w-0 flex-1 text-sm', disabled ? 'text-zinc-400' : 'text-zinc-700 dark:text-zinc-300')}>
        {label}
      </label>
      {slider && (
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-28 shrink-0 accent-accent-600 sm:w-40"
        />
      )}
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft ?? String(value)}
        disabled={disabled}
        onChange={(e) => {
          const text = e.target.value;
          setDraft(text);
          const n = Number(text);
          if (text !== '' && Number.isInteger(n) && n >= min && n <= max) onChange(n);
        }}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && commit((e.target as HTMLInputElement).value)}
        className={cx(inputBaseClass, 'h-8 w-16 shrink-0 px-2 text-center tabular-nums disabled:opacity-50')}
      />
    </div>
  );
}

/** Colors digits and symbols so a password is easier to read back. */
export function ColoredPassword({ value }: { value: string }) {
  return (
    <>
      {[...value].map((ch, i) => (
        <span key={i} className={/[0-9]/.test(ch) ? 'text-sky-600 dark:text-sky-400' : /[A-Za-z]/.test(ch) ? undefined : 'text-rose-600 dark:text-rose-400'}>
          {ch}
        </span>
      ))}
    </>
  );
}

export function GeneratorPanel({ value, onChange, onUse, onCopy, footer }: {
  value: GeneratorOptions;
  onChange: (o: GeneratorOptions) => void;
  onUse?: (password: string) => void;
  onCopy?: () => void;
  footer?: ReactNode;
}) {
  const t = useT();
  const [nonce, setNonce] = useState(0);
  const [copied, setCopied] = useState(false);
  const key = JSON.stringify(value);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const password = useMemo(() => generate(clampGeneratorOptions(value)), [key, nonce]);
  const bits = estimateEntropyBits(value);
  const level = bits < 50 ? 0 : bits < 80 ? 1 : bits < 110 ? 2 : 3;

  const set = (next: GeneratorOptions) => {
    setCopied(false);
    onChange(clampGeneratorOptions(next));
  };
  const c = value.chars;
  const w = value.words;
  const setChars = (p: Partial<GeneratorOptions['chars']>) => set({ ...value, chars: { ...c, ...p } });
  const setWords = (p: Partial<GeneratorOptions['words']>) => set({ ...value, words: { ...w, ...p } });
  const onCount = [c.upper, c.lower, c.digits, c.symbols].filter(Boolean).length;
  const lockIfLast = (on: boolean) => on && onCount === 1;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
        <div data-testid="generated-password" className="min-h-12 font-mono text-[17px] leading-relaxed break-all select-all" aria-live="polite">
          <ColoredPassword value={password} />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="text-xs text-zinc-500">
            {t.entropyLabel}: <span className="font-medium text-zinc-700 dark:text-zinc-300">{t.entropyLevels[level]}</span>{' '}
            <span data-testid="entropy" className="tabular-nums">{`${Math.round(bits)} bit`}</span>
          </span>
          <div className="ml-auto flex items-center gap-1">
            <IconButton label={t.regenerate} onClick={() => (setNonce((n) => n + 1), setCopied(false))}>
              <RefreshCw size={15} />
            </IconButton>
            <IconButton
              label={copied ? t.copied : t.copy}
              onClick={() =>
                void copySecret(password).then(
                  () => {
                    setCopied(true);
                    onCopy?.();
                  },
                  () => setCopied(false),
                )
              }
            >
              {copied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
            </IconButton>
          </div>
        </div>
      </div>

      <ToggleGroup.Root
        type="single"
        value={value.mode}
        onValueChange={(m) => m && set({ ...value, mode: m as GeneratorOptions['mode'] })}
        className="grid grid-cols-2 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
      >
        {(
          [
            ['chars', t.generatorModeChars],
            ['words', t.generatorModeWords],
          ] as const
        ).map(([v, label]) => (
          <ToggleGroup.Item
            key={v}
            value={v}
            className="rounded-md py-1.5 text-sm font-medium text-zinc-600 data-[state=on]:bg-white data-[state=on]:text-zinc-900 data-[state=on]:shadow-sm dark:text-zinc-400 dark:data-[state=on]:bg-zinc-950 dark:data-[state=on]:text-zinc-100"
          >
            {label}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>

      {value.mode === 'chars' ? (
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          <NumberRow label={t.length} value={c.length} min={LENGTH_MIN} max={LENGTH_MAX} onChange={(length) => setChars({ length })} slider />
          <div className="py-1">
            <Toggle label={t.upper} checked={c.upper} disabled={lockIfLast(c.upper)} onChange={(upper) => setChars({ upper })} />
            <Toggle label={t.lower} checked={c.lower} disabled={lockIfLast(c.lower)} onChange={(lower) => setChars({ lower })} />
            <Toggle label={t.digits} checked={c.digits} disabled={lockIfLast(c.digits)} onChange={(digits) => setChars({ digits })} />
            <Toggle label={t.symbols} checked={c.symbols} disabled={lockIfLast(c.symbols)} onChange={(symbols) => setChars({ symbols })} />
          </div>
          <div className="py-1">
            <NumberRow label={t.minDigits} value={c.minDigits} min={0} max={c.length} disabled={!c.digits} onChange={(minDigits) => setChars({ minDigits })} />
            <NumberRow label={t.minSymbols} value={c.minSymbols} min={0} max={c.length} disabled={!c.symbols} onChange={(minSymbols) => setChars({ minSymbols })} />
          </div>
          <div className="py-1">
            <Toggle label={t.avoidAmbiguous} checked={c.avoidAmbiguous} onChange={(avoidAmbiguous) => setChars({ avoidAmbiguous })} />
            <SymbolSetRow disabled={!c.symbols} value={c.symbolSet} label={t.symbolSet} onChange={(symbolSet) => setChars({ symbolSet })} />
          </div>
        </div>
      ) : (
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          <NumberRow label={t.wordCount} value={w.words} min={WORDS_MIN} max={WORDS_MAX} onChange={(words) => setWords({ words })} slider />
          <div className="py-1">
            <SymbolSetRow value={w.separator} label={t.separator} maxLength={3} onChange={(separator) => setWords({ separator })} />
            <Toggle label={t.capitalize} checked={w.capitalize} onChange={(capitalize) => setWords({ capitalize })} />
            <Toggle label={t.includeNumber} checked={w.includeNumber} onChange={(includeNumber) => setWords({ includeNumber })} />
          </div>
        </div>
      )}

      {(onUse || footer) && (
        <div className="flex flex-wrap items-center gap-2">
          {onUse && <Button onClick={() => onUse(password)}>{t.usePassword}</Button>}
          {footer}
        </div>
      )}
    </div>
  );
}

function SymbolSetRow({ label, value, onChange, disabled, maxLength }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; maxLength?: number }) {
  const id = useId();
  // Local text so the field can be emptied while typing; empty sets are ignored.
  const [text, setText] = useState(value);
  return (
    <div className="flex items-center gap-3 py-1.5">
      <label htmlFor={id} className={cx('min-w-0 flex-1 text-sm', disabled ? 'text-zinc-400' : 'text-zinc-700 dark:text-zinc-300')}>
        {label}
      </label>
      <input
        id={id}
        value={text}
        disabled={disabled}
        maxLength={maxLength}
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value !== '' || maxLength) onChange(e.target.value);
        }}
        className={cx(inputBaseClass, 'h-8 shrink-0 px-2 font-mono disabled:opacity-50', maxLength ? 'w-16 text-center' : 'w-40 sm:w-44')}
      />
    </div>
  );
}
