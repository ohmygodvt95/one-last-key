import { type CategoryData, type VaultStore, isLogin } from '@my-password/core';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button, Dialog, IconButton, Input, useConfirm } from '../components/ui';
import { useT } from '../i18n';
import { saveErrorText } from '../saveError';

export function CategoryManager({ open, onOpenChange, store, categories }: { open: boolean; onOpenChange: (o: boolean) => void; store: VaultStore; categories: { id: string; name: string }[] }) {
  const t = useT();
  const { confirm, dialog } = useConfirm({ cancelLabel: t.cancel });
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(saveErrorText(t, e));
    }
  };

  async function add(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    await run(() => store.save(null, { kind: 'category', name: n } satisfies CategoryData));
    setName('');
  }

  async function remove(id: string) {
    if (!(await confirm({ title: t.deleteCategoryConfirm, confirmLabel: t.delete, tone: 'danger' }))) return;
    await run(async () => {
      for (const it of store.items()) {
        if (isLogin(it.data) && it.data.categoryId === id) await store.save(it.id, { ...it.data, categoryId: null });
      }
      await store.remove(id);
      await store.purge(id);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.manageCategories} closeLabel={t.close}>
      <form onSubmit={add} className="mb-4 flex gap-2">
        <Input aria-label={t.newCategory} placeholder={t.newCategory} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" disabled={!name.trim()}>
          {t.add}
        </Button>
      </form>
      {error && <p className="mb-3 text-sm text-danger-text">{error}</p>}
      <ul className="divide-y divide-border">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center gap-2 py-1.5">
            {editing?.id === c.id ? (
              <form
                className="flex flex-1 items-center gap-1"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const n = editing.name.trim();
                  if (n) await run(() => store.save(c.id, { kind: 'category', name: n }));
                  setEditing(null);
                }}
              >
                <Input autoFocus aria-label={t.rename} value={editing.name} onChange={(e) => setEditing({ id: c.id, name: e.target.value })} />
                <IconButton label={t.save} type="submit">
                  <Check size={15} />
                </IconButton>
                <IconButton label={t.cancel} onClick={() => setEditing(null)}>
                  <X size={15} />
                </IconButton>
              </form>
            ) : (
              <>
                <span className="flex-1 truncate text-sm">{c.name}</span>
                <IconButton label={t.rename} onClick={() => setEditing(c)}>
                  <Pencil size={14} />
                </IconButton>
                <IconButton label={t.delete} onClick={() => remove(c.id)}>
                  <Trash2 size={14} />
                </IconButton>
              </>
            )}
          </li>
        ))}
      </ul>
      {dialog}
    </Dialog>
  );
}
