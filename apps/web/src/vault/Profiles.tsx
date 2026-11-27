import { PROFILE_FIELDS, type ProfileData } from '@my-password/core';
import { ArrowLeft, Copy, IdCard, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Alert, Button, Field, IconButton, Input, cx, inputClass, useConfirm } from '../components/ui';
import { useT } from '../i18n';
import type { ProfileItem } from './filters';
import { saveErrorText } from '../saveError';

type Category = { id: string; name: string };

export function ProfileList({ items, selectedId, onSelect, emptyText }: { items: ProfileItem[]; selectedId: string | null; onSelect: (id: string) => void; emptyText: string }) {
  const t = useT();
  if (!items.length) return <p className="p-6 text-center text-sm text-fg-subtle">{emptyText}</p>;
  return (
    <ul className="divide-y divide-border">
      {items.map((p) => (
        <li key={p.id}>
          <button
            onClick={() => onSelect(p.id)}
            aria-current={selectedId === p.id ? 'true' : undefined}
            className={cx('flex w-full items-center gap-3 px-4 py-2.5 text-left', selectedId === p.id ? 'bg-accent-soft' : 'hover:bg-surface-hover')}
          >
            <div aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-sunken text-fg-muted">
              <IdCard size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{p.data.name || t.untitledProfile}</div>
              <div className="truncate text-xs text-fg-subtle">{[p.data.fullName, p.data.email].filter(Boolean).join(' · ') || '—'}</div>
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ProfileDetail(props: {
  item: ProfileItem | null;
  draft: ProfileData | null;
  categories: Category[];
  onEdit: () => void;
  onCancel: () => void;
  onBack: () => void;
  onSave: (id: string | null, d: ProfileData, baseRevision?: number) => Promise<void>;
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
        <EditProfile key={item?.id ?? 'new'} initial={draft} categories={props.categories} onCancel={props.onCancel} onSave={(d) => props.onSave(item?.id ?? null, d, item?.revision)} />
      ) : item ? (
        <ViewProfile {...props} item={item} categories={props.categories} />
      ) : null}
    </div>
  );
}

function ViewProfile({ item, categories, onEdit, onTrash, onRestore, onPurge }: { item: ProfileItem; categories: Category[]; onEdit: () => void; onTrash: (id: string) => void; onRestore: (id: string) => void; onPurge: (id: string) => void }) {
  const t = useT();
  const { confirm, dialog } = useConfirm({ cancelLabel: t.cancel });
  const d = item.data;
  const inTrash = !!item.deletedAt;
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-sunken text-fg-muted">
          <IdCard size={17} />
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">{d.name || t.untitledProfile}</h2>
          <p className="text-sm text-fg-subtle">{categories.find((c) => c.id === d.categoryId)?.name ?? t.uncategorized}</p>
        </div>
      </div>
      {inTrash && <Alert tone="warning">{t.inTrashNotice}</Alert>}
      <dl className="-mx-3">
        {PROFILE_FIELDS.filter((f) => d[f]).map((f) => (
          <div key={f} className="flex items-center gap-1 rounded-lg px-3 py-2 hover:bg-surface-hover">
            <div className="min-w-0 flex-1">
              <dt className="text-xs text-fg-subtle">{t.profileFields[f]}</dt>
              <dd className="truncate text-sm">{d[f]}</dd>
            </div>
            <IconButton label={`${t.copy} ${t.profileFields[f]}`} onClick={() => void navigator.clipboard.writeText(d[f]).catch(() => {})}>
              <Copy size={15} />
            </IconButton>
          </div>
        ))}
      </dl>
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

function EditProfile({ initial, categories, onSave, onCancel }: { initial: ProfileData; categories: Category[]; onSave: (d: ProfileData) => Promise<void>; onCancel: () => void }) {
  const t = useT();
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSave({ ...d, name: d.name.trim() || d.fullName.trim() });
    } catch (err) {
      setError(saveErrorText(t, err));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={t.profileName}>{(id) => <Input id={id} autoFocus value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        {PROFILE_FIELDS.map((f) => (
          <div key={f} className={f === 'fullName' || f === 'address1' || f === 'address2' ? 'sm:col-span-2' : undefined}>
            <Field label={t.profileFields[f]}>
              {(id) => (
                <Input
                  id={id}
                  autoComplete="off"
                  type={f === 'email' ? 'email' : f === 'phone' ? 'tel' : 'text'}
                  value={d[f]}
                  onChange={(e) => setD({ ...d, [f]: e.target.value })}
                />
              )}
            </Field>
          </div>
        ))}
      </div>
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
