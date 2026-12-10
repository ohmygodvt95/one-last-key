import { type TotpParams, parseTotp, totpCode, totpRemaining } from '@my-password/core';
import { ExternalLink, Plus, Timer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button, EmptyState, IconButton, ItemAvatar, SearchInput } from '../components/ui';
import { useT } from '../i18n';
import type { AuthEntry } from './authenticator';

const group = (code: string) => code.replace(/^(\d{3,4})(\d{3,4})$/, '$1 $2');

/** The countdown ring of a code, as in the item view. */
function Ring({ left, period }: { left: number; period: number }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-fg-subtle tabular-nums" aria-label={`${left}s`}>
      <svg viewBox="0 0 20 20" className="size-5 -rotate-90" aria-hidden="true">
        <circle cx="10" cy="10" r="8" fill="none" strokeWidth="2.5" className="stroke-border" />
        <circle cx="10" cy="10" r="8" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${(left / period) * 50.3} 50.3`} className={left <= 5 ? 'stroke-danger' : 'stroke-accent'} />
      </svg>
      <span className="w-4 text-right">{left}</span>
    </span>
  );
}

function CodeCard({ entry, onCopy, onOpen }: { entry: AuthEntry; onCopy: (code: string) => void; onOpen: (id: string) => void }) {
  const t = useT();
  const params = useMemo<TotpParams | null>(() => {
    try {
      return parseTotp(entry.secret);
    } catch {
      return null;
    }
  }, [entry.secret]);
  const [state, setState] = useState<{ code: string; next: string; left: number; period: number } | null>(null);
  useEffect(() => {
    if (!params) return;
    let live = true;
    const tick = async () => {
      const now = Date.now();
      const [code, next] = await Promise.all([totpCode(params, now), totpCode(params, now + params.period * 1000)]);
      if (live) setState({ code, next, left: totpRemaining(params, now), period: params.period });
    };
    void tick();
    const id = setInterval(tick, 1000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [params]);

  return (
    <li className="flex flex-col gap-3 rounded-card border bg-surface-raised p-4 shadow-raised" data-testid="auth-card">
      <div className="flex min-w-0 items-center gap-3">
        <ItemAvatar name={entry.name || '?'} seed={entry.url || entry.name} size={32} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-fg">{entry.name}</div>
          {entry.username && <div className="truncate text-xs text-fg-subtle">{entry.username}</div>}
        </div>
        <IconButton label={t.authOpen} onClick={() => onOpen(entry.id)}>
          <ExternalLink size={15} />
        </IconButton>
      </div>
      {!params ? (
        <p className="text-sm text-danger-text">{t.totpInvalid}</p>
      ) : (
        <div className="flex items-end justify-between gap-3">
          <button
            type="button"
            aria-label={t.authCopy(entry.name)}
            title={t.copyTotp}
            disabled={!state}
            onClick={() => state && onCopy(state.code)}
            className="focus-ring -mx-1 rounded-control px-1 text-left font-mono text-2xl tracking-widest text-fg tabular-nums hover:text-accent-text"
          >
            <span data-testid="auth-code">{state ? group(state.code) : '••• •••'}</span>
          </button>
          {state && (
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Ring left={state.left} period={state.period} />
              {state.left <= 5 && (
                <span className="text-xs text-fg-subtle tabular-nums">
                  {t.authNext}: <span className="font-mono">{group(state.next)}</span>
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * Every 2FA code in the vault on one screen, like an authenticator app. Codes are computed here
 * from the keys in the (decrypted) items; nothing is sent anywhere.
 */
export function AuthenticatorView({ entries, query, onQuery, total, onCopy, onOpen, onAdd }: {
  entries: AuthEntry[];
  query: string;
  onQuery: (q: string) => void;
  /** How many items have a key, before the search. */
  total: number;
  onCopy: (code: string) => void;
  onOpen: (id: string) => void;
  onAdd: () => void;
}) {
  const t = useT();
  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold">{t.authenticator}</h1>
          <p className="mt-1 max-w-2xl text-sm text-fg-muted">{t.authenticatorLead}</p>
        </div>
        <Button size="sm" onClick={onAdd}>
          <Plus size={15} /> {t.addTotp}
        </Button>
      </div>
      {total > 0 && <SearchInput value={query} onValueChange={onQuery} placeholder={t.authSearch} aria-label={t.authSearch} clearLabel={t.clearSearch} className="max-w-md" />}
      {total === 0 ? (
        <EmptyState
          icon={<Timer size={22} />}
          title={t.authEmptyTitle}
          description={t.authEmptyBody}
        >
          <Button size="sm" className="mt-4" onClick={onAdd}>
            <Plus size={15} /> {t.addTotp}
          </Button>
        </EmptyState>
      ) : entries.length === 0 ? (
        <p className="text-sm text-fg-subtle">{t.authNoResults}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {entries.map((e) => (
            <CodeCard key={e.id} entry={e} onCopy={onCopy} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </div>
  );
}
