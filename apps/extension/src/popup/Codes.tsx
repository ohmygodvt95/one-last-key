import { Button, EmptyState, ItemAvatar } from '@my-password/ui';
import { Plus, Timer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { type ItemSummary, rpc } from '../shared/messages';

const group = (code: string) => code.replace(/^(\d{3,4})(\d{3,4})$/, '$1 $2');

/** One row: the live code from the service worker (the popup never sees the key), with its countdown. */
export function CodeRow({ item, onCopy, onError }: { item: ItemSummary; onCopy: (item: ItemSummary) => void; onError: (e: unknown) => void }) {
  const [state, setState] = useState<{ code: string; left: number; period: number } | null>(null);
  const fail = useRef(onError);
  fail.current = onError;
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const r = await rpc<{ code: string; remaining: number; period: number }>({ type: 'totp', id: item.id, peek: true });
        if (!live) return;
        setState({ code: r.code, left: r.remaining, period: r.period });
        // Ask again when this code runs out: the service worker knows the exact time left.
        timer = setTimeout(load, Math.max(1, r.remaining) * 1000);
      } catch (e) {
        if (live) fail.current(e);
      }
    };
    void load();
    const tick = setInterval(() => setState((s) => (s && s.left > 1 ? { ...s, left: s.left - 1 } : s)), 1000);
    return () => {
      live = false;
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, [item.id]);

  return (
    <li>
      <button
        type="button"
        data-testid="popup-code"
        aria-label={`${t.copyCode}: ${item.name}`}
        onClick={() => onCopy(item)}
        className="focus-ring flex w-full items-center gap-3 rounded-control px-2.5 py-2 text-left hover:bg-surface-hover"
      >
        <ItemAvatar name={item.name || '?'} seed={item.url || item.name} size={32} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-ui font-medium text-fg">{item.name}</span>
          {item.username && <span className="block truncate text-xs text-fg-subtle">{item.username}</span>}
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-mono text-lg tracking-widest text-fg tabular-nums">{state ? group(state.code) : '••• •••'}</span>
          {state && <span className={state.left <= 5 ? 'block text-2xs text-danger-text tabular-nums' : 'block text-2xs text-fg-subtle tabular-nums'}>{state.left}s</span>}
        </span>
      </button>
    </li>
  );
}

/** The Authenticator tab: every 2FA code, a click copies one (cleared from the clipboard after 30 seconds). */
export function Codes({ items, searching, onCopy, onAdd, onError }: { items: ItemSummary[]; searching: boolean; onCopy: (item: ItemSummary) => void; onAdd: () => void; onError: (e: unknown) => void }) {
  const add = (
    <Button variant="secondary" size="sm" onClick={onAdd}>
      <Plus size={15} />
      {t.addCode}
    </Button>
  );
  if (!items.length) {
    return searching ? (
      <EmptyState className="!px-4 !py-8" title={t.emptySearch} description={t.emptySearchHint} />
    ) : (
      <EmptyState className="!px-4 !py-8" icon={<Timer size={22} />} title={t.codesEmpty} description={t.codesEmptyHint}>
        {add}
      </EmptyState>
    );
  }
  return (
    <div className="p-1.5">
      <div className="flex justify-end px-1 pt-0.5 pb-1.5">{add}</div>
      <ul className="space-y-0.5" aria-label={t.tabCodes}>
        {items.map((i) => (
          <CodeRow key={i.id} item={i} onCopy={onCopy} onError={onError} />
        ))}
      </ul>
    </div>
  );
}
