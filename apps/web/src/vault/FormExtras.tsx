import { type CustomField, type CustomFieldType, FIELDS_MAX, TAG_MAX_LENGTH, normalizeTags } from '@my-password/core';
import { Plus, X } from 'lucide-react';
import { type KeyboardEvent, useId, useState } from 'react';
import { Button, IconButton, Input, PasswordInput, Select, cx, inputBaseClass } from '../components/ui';
import { useT } from '../i18n';
import { fold } from './filters';

const MAX_SUGGESTIONS = 8;

/**
 * Tags as removable chips with a text box: Enter or a comma adds what was typed, Backspace on
 * an empty box removes the last tag, and tags already used elsewhere are offered underneath.
 */
export function TagsInput({ value, onChange, known }: { value: string[]; onChange: (tags: string[]) => void; known: string[] }) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState('');
  const has = (tag: string) => value.some((v) => fold(v) === fold(tag));
  const add = (raw: string) => {
    const next = normalizeTags([...value, ...raw.split(',')]);
    if (next.length !== value.length) onChange(next);
    setText('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && text.trim()) {
      e.preventDefault(); // Enter adds the tag instead of saving the form
      add(text);
    } else if (e.key === ',') e.preventDefault();
    else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
  };
  const q = fold(text.trim());
  const suggestions = known.filter((k) => !has(k) && (!q || fold(k).includes(q))).slice(0, MAX_SUGGESTIONS);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-fg">
        {t.tags}
      </label>
      <div className={cx(inputBaseClass, 'flex min-h-10 flex-wrap items-center gap-1.5 px-2 py-1.5 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30')}>
        {value.map((tag) => (
          <span key={tag} data-testid="tag-chip" className="inline-flex h-6 max-w-full items-center gap-0.5 rounded-full bg-accent-soft pr-0.5 pl-2.5 text-xs font-medium text-accent-text">
            <span className="truncate">{tag}</span>
            <button type="button" aria-label={t.removeTag(tag)} onClick={() => onChange(value.filter((v) => v !== tag))} className="focus-ring flex size-5 shrink-0 items-center justify-center rounded-full hover:bg-accent/20">
              <X size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          maxLength={TAG_MAX_LENGTH + 1}
          autoComplete="off"
          placeholder={value.length ? undefined : t.addTag}
          onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setText(e.target.value))}
          onKeyDown={onKey}
          onBlur={() => text.trim() && add(text)}
          className="h-6 min-w-24 flex-1 bg-transparent px-1 text-sm text-fg outline-none placeholder:text-fg-subtle"
        />
      </div>
      {suggestions.length > 0 ? (
        <div role="group" aria-label={t.tagSuggestions} className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-fg-subtle">{t.tagSuggestions}:</span>
          {suggestions.map((s) => (
            // mousedown would blur the box and add the half-typed text; keep focus where it is.
            <button key={s} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(s)} className="focus-ring inline-flex h-6 items-center rounded-full border px-2.5 text-xs text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg">
              {s}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-fg-subtle">{t.tagsHint}</p>
      )}
    </div>
  );
}

/** The person's own fields: a label, a value and how to show it (text, hidden, link). */
export function FieldsEditor({ value, onChange }: { value: CustomField[]; onChange: (fields: CustomField[]) => void }) {
  const t = useT();
  const set = (i: number, patch: Partial<CustomField>) => onChange(value.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  return (
    <div className="space-y-3">
      <span className="block text-sm font-medium text-fg">{t.customFields}</span>
      {value.map((f, i) => (
        <div key={i} data-testid="custom-field" className="grid grid-cols-[1fr_auto] gap-2 max-sm:border-b max-sm:pb-3 max-sm:last-of-type:border-b-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto_auto]">
          <Input aria-label={`${t.fieldLabel} ${i + 1}`} placeholder={t.fieldLabel} value={f.label} onChange={(e) => set(i, { label: e.target.value })} className="max-sm:col-span-2" />
          <div className="min-w-0 max-sm:col-span-2">
            {f.type === 'hidden' ? (
              <PasswordInput aria-label={`${t.fieldValue} ${i + 1}`} placeholder={t.fieldValue} autoComplete="off" value={f.value} onChange={(e) => set(i, { value: e.target.value })} showLabel={t.show} hideLabel={t.hide} />
            ) : (
              <Input aria-label={`${t.fieldValue} ${i + 1}`} placeholder={f.type === 'url' ? 'https://' : t.fieldValue} inputMode={f.type === 'url' ? 'url' : undefined} autoComplete="off" value={f.value} onChange={(e) => set(i, { value: e.target.value })} />
            )}
          </div>
          <Select
            aria-label={`${t.fieldType} ${i + 1}`}
            className="w-full sm:w-32"
            value={f.type}
            onChange={(e) => set(i, { type: e.target.value as CustomFieldType })}
            options={(['text', 'hidden', 'url'] as const).map((v) => ({ value: v, label: t.fieldTypes[v] }))}
          />
          <IconButton label={`${t.removeField} ${i + 1}`} className="mt-1" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <X size={15} />
          </IconButton>
        </div>
      ))}
      {value.length < FIELDS_MAX && (
        <Button type="button" variant="ghost" size="sm" className="-ml-1.5" onClick={() => onChange([...value, { label: '', value: '', type: 'text' }])}>
          <Plus size={14} /> {t.addField}
        </Button>
      )}
    </div>
  );
}
