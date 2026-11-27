import { ChevronRight, Globe } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState, ItemAvatar, SearchInput } from '../components/ui';
import { useT } from '../i18n';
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
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8 sm:py-8">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">
          {t.sites} <span className="ml-1 text-sm font-normal text-fg-subtle tabular-nums">{sites.length}</span>
        </h1>
        <SearchInput value={query} onValueChange={setQuery} placeholder={t.searchSites} aria-label={t.searchSites} clearLabel={t.clearSearch} className="ml-auto w-full sm:w-64" />
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={<Globe size={22} />} title={sites.length ? t.noResults : t.noSites} />
      ) : (
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s) => (
            <li key={s.domain}>
              <button
                onClick={() => onOpen(s.domain)}
                className="group focus-ring flex w-full items-center gap-3 rounded-card border bg-surface-raised px-3 py-2.5 text-left shadow-raised transition-colors hover:border-accent-border hover:bg-accent-soft"
              >
                <ItemAvatar name={s.domain} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{s.domain}</span>
                  <span className="block text-xs text-fg-subtle">{t.loginCount(s.count)}</span>
                </span>
                <ChevronRight size={15} className="shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-fg-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
