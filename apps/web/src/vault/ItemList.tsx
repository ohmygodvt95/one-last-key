import { registrableDomain } from '@my-password/core';
import { Star } from 'lucide-react';
import { ItemAvatar, cx } from '../components/ui';
import { useT } from '../i18n';
import type { LoginItem } from './filters';

/** A login's avatar: first letter of its name, coloured by its site so one site's logins match. */
export function Avatar({ name, url }: { name: string; url?: string }) {
  const domain = url ? registrableDomain(url) : null;
  return <ItemAvatar name={name || domain || '?'} seed={domain ?? name} size={36} />;
}

export function ItemList({ items, selectedId, onSelect, emptyText }: { items: LoginItem[]; selectedId: string | null; onSelect: (id: string) => void; emptyText: string }) {
  const t = useT();
  if (items.length === 0) return <p className="p-6 text-center text-sm text-fg-subtle">{emptyText}</p>;
  return (
    <ul className="divide-y divide-border">
      {items.map((i) => (
        <li key={i.id}>
          <button
            onClick={() => onSelect(i.id)}
            aria-current={selectedId === i.id ? 'true' : undefined}
            className={cx(
              'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors',
              selectedId === i.id ? 'bg-accent-soft' : 'hover:bg-surface-hover',
            )}
          >
            <Avatar name={i.data.name} url={i.data.urls[0]?.url} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-medium">{i.data.name || t.untitled}</span>
                {i.data.favorite && <Star size={12} className="shrink-0 fill-accent text-accent" />}
              </div>
              <div className="truncate text-xs text-fg-subtle">{i.data.username || registrableDomain(i.data.urls[0]?.url ?? '') || '—'}</div>
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
