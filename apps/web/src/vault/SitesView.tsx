import { ChevronRight, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useT } from '../i18n';
import { Avatar } from './ItemList';
import { fold } from './filters';

/** Every site with saved logins, on its own screen so the sidebar stays short. */
export function SitesView({ sites, onOpen }: { sites: { domain: string; count: number }[]; onOpen: (domain: string) => void }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = fold(query.trim());
    return q ? sites.filter((s) => fold(s.domain).includes(q)) : sites;
  }, [sites, query]);
  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold tracking-tight">
          {t.sites} <span className="ml-1 text-sm font-normal text-zinc-500 tabular-nums">{sites.length}</span>
        </h1>
        <div className="relative ml-auto w-full sm:w-64">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchSites}
            aria-label={t.searchSites}
            className="h-9 w-full rounded-lg border border-zinc-200 bg-white pr-3 pl-9 text-sm focus:border-accent-500 focus:ring-2 focus:ring-accent-500/30 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
          />
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="p-10 text-center text-sm text-zinc-500">{sites.length ? t.noResults : t.noSites}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s) => (
            <li key={s.domain}>
              <button
                onClick={() => onOpen(s.domain)}
                className="group flex w-full items-center gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-accent-500/50 hover:bg-accent-50/50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-accent-500/50 dark:hover:bg-accent-700/10"
              >
                <Avatar name={s.domain} url={`https://${s.domain}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{s.domain}</span>
                  <span className="block text-xs text-zinc-500">{t.loginCount(s.count)}</span>
                </span>
                <ChevronRight size={15} className="shrink-0 text-zinc-300 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-500 dark:text-zinc-600" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
