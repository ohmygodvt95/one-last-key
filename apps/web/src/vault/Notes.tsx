import type { NoteData } from '@my-password/core';
import { ArrowLeft, Copy, NotebookPen, Pencil, RotateCcw, Star, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Alert, Button, Field, IconButton, Input, cx, inputClass, useConfirm } from '../components/ui';
import { useT } from '../i18n';
import type { NoteItem } from './filters';
import { saveErrorText } from '../saveError';

type Category = { id: string; name: string };

export function NoteList({ items, selectedId, onSelect, emptyText }: { items: NoteItem[]; selectedId: string | null; onSelect: (id: string) => void; emptyText: string }) {
  const t = useT();
  if (!items.length) return <p className="p-6 text-center text-sm text-fg-subtle">{emptyText}</p>;
  return (
    <ul className="divide-y divide-border">
      {items.map((n) => (
        <li key={n.id}>
          <button
            onClick={() => onSelect(n.id)}
            aria-current={selectedId === n.id ? 'true' : undefined}
            className={cx('flex w-full items-center gap-3 px-4 py-2.5 text-left', selectedId === n.id ? 'bg-accent-soft' : 'hover:bg-surface-hover')}
          >
            <div aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-sunken text-fg-muted">
              <NotebookPen size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-medium">{n.data.name || t.untitledNote}</span>
                {n.data.favorite && <Star size={12} className="shrink-0 fill-accent text-accent" />}
              </div>
              <div className="truncate text-xs text-fg-subtle">{n.data.notes.split('\n')[0] || '—'}</div>
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function NoteDetail(props: {
  item: NoteItem | null;
  draft: NoteData | null;
  categories: Category[];
  onEdit: () => void;
  onCancel: () => void;
  onBack: () => void;
  onSave: (id: string | null, d: NoteData, baseRevision?: number) => Promise<void>;
  onTrash: (id: string) => void;
  onRestore: (id: string) => void;
  onPurge: (id: string) => void;
}) {
  const t = useT();
  const { item, draft } = props;
  return (
    <div className="mx-auto max-w-xl p-5 sm:p-6">
      <button onClick={props.onBack} className="mb-4 inline-flex items-center gap-1 text-sm text-fg-subtle hover:text-fg md:hidden">
        <ArrowLeft size={15} /> {t.back2}
      </button>
      {draft ? (
        <EditNote key={item?.id ?? 'new'} initial={draft} categories={props.categories} onCancel={props.onCancel} onSave={(d) => props.onSave(item?.id ?? null, d, item?.revision)} />
      ) : item ? (
        <ViewNote {...props} item={item} />
      ) : null}
    </div>
  );
}

function ViewNote({ item, categories, onEdit, onTrash, onRestore, onPurge, onSave }: { item: NoteItem; categories: Category[]; onEdit: () => void; onTrash: (id: string) => void; onRestore: (id: string) => void; onPurge: (id: string) => void; onSave: (id: string | null, d: NoteData, baseRevision?: number) => Promise<void> }) {
  const t = useT();
  const { confirm, dialog } = useConfirm({ cancelLabel: t.cancel });
  const d = item.data;
  const inTrash = !!item.deletedAt;
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <div aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-sunken text-fg-muted">
          <NotebookPen size={17} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">{d.name || t.untitledNote}</h2>
          <p className="text-sm text-fg-subtle">{categories.find((c) => c.id === d.categoryId)?.name ?? t.uncategorized}</p>
        </div>
        {!inTrash && (
          <IconButton label={t.favorite} onClick={() => void onSave(item.id, { ...d, favorite: !d.favorite }, item.revision)}>
            <Star size={17} className={d.favorite ? 'fill-accent text-accent' : undefined} />
          </IconButton>
        )}
      </div>
      {inTrash && <Alert tone="warning">{t.inTrashNotice}</Alert>}
      <div className="relative rounded-lg border border-border bg-surface-sunken p-3">
        <p data-testid="note-body" className="pr-8 text-sm whitespace-pre-wrap break-words">{d.notes}</p>
        <IconButton label={t.copy} className="absolute top-2 right-2" onClick={() => void navigator.clipboard.writeText(d.notes).catch(() => {})}>
          <Copy size={15} />
        </IconButton>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        {inTrash ? (
          <>
            <Button variant="secondary" onClick={() => onRestore(item.id)}>
              <RotateCcw size={15} /> {t.restore}
            </Button>
            <Button variant="danger" onClick={async () => (await confirm({ title: t.deleteForeverConfirm, confirmLabel: t.deleteForever, tone: 'danger' })) && onPurge(item.id)}>
              <Trash2 size={15} /> {t.deleteForever}
            </Button>
            {dialog}
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onEdit}>
              <Pencil size={15} /> {t.edit}
            </Button>
            <Button variant="ghost" onClick={() => onTrash(item.id)}>
              <Trash2 size={15} /> {t.moveToTrash}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function EditNote({ initial, categories, onSave, onCancel }: { initial: NoteData; categories: Category[]; onSave: (d: NoteData) => Promise<void>; onCancel: () => void }) {
  const t = useT();
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSave({ ...d, name: d.name.trim() || d.notes.split('\n')[0]!.slice(0, 60) });
    } catch (err) {
      setError(saveErrorText(t, err));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={t.noteTitle}>{(id) => <Input id={id} autoFocus value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />}</Field>
      <Field label={t.noteBody}>
        {(id) => <textarea id={id} rows={10} spellCheck={false} className={cx(inputClass, 'h-auto py-2 font-mono')} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} />}
      </Field>
      <Field label={t.category}>
        {(id) => (
          <select id={id} className={inputClass} value={d.categoryId ?? ''} onChange={(e) => setD({ ...d, categoryId: e.target.value || null })}>
            <option value="">{t.uncategorized}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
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
