import { registrableDomain } from '@my-password/core';
import { Star } from 'lucide-react';
import { cx } from '../components/ui';
import { useT } from '../i18n';
import type { LoginItem } from './filters';

export function Avatar({ name, url }: { name: string; url?: string }) {
  const domain = url ? registrableDomain(url) : null;
  const letter = (name || domain || '?').trim().charAt(0).toUpperCase();
  let hue = 0;
  for (const ch of domain ?? name) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return (
    <div
      aria-hidden
      className="flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-white"
      style={{ background: `oklch(0.6 0.13 ${hue})` }}
    >
      {letter}
    </div>
  );
}

export function ItemList({ items, selectedId, onSelect, emptyText }: { items: LoginItem[]; selectedId: string | null; onSelect: (id: string) => void; emptyText: string }) {
  const t = useT();
  if (items.length === 0) return <p className="p-6 text-center text-sm text-zinc-500">{emptyText}</p>;
  return (
    <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
      {items.map((i) => (
        <li key={i.id}>
          <button
            onClick={() => onSelect(i.id)}
            aria-current={selectedId === i.id ? 'true' : undefined}
            className={cx(
              'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors',
              selectedId === i.id ? 'bg-accent-50 dark:bg-accent-700/20' : 'hover:bg-zinc-50 dark:hover:bg-zinc-900',
            )}
          >
            <Avatar name={i.data.name} url={i.data.urls[0]?.url} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-medium">{i.data.name || t.untitled}</span>
                {i.data.favorite && <Star size={12} className="shrink-0 fill-amber-400 text-amber-400" />}
              </div>
              <div className="truncate text-xs text-zinc-500">{i.data.username || registrableDomain(i.data.urls[0]?.url ?? '') || '—'}</div>
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
