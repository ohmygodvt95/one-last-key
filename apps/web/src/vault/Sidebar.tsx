import { FolderClosed, Globe, IdCard, Inbox, NotebookPen, Settings, Settings2, ShieldCheck, Star, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from '../components/ui';
import { useT } from '../i18n';
import type { Filter } from './filters';

export type SidebarProps = {
  filter: Filter;
  onFilter: (f: Filter) => void;
  categories: { id: string; name: string }[];
  siteCount: number;
  sitesActive: boolean;
  onOpenSites: () => void;
  counts: { all: number; favorites: number; trash: number; uncategorized: number; profiles: number; notes: number; byCategory: Map<string, number> };
  onManageCategories: () => void;
  settingsActive: boolean;
  onOpenSettings: () => void;
  healthActive: boolean;
  onOpenHealth: () => void;
};

const same = (a: Filter, b: Filter) => JSON.stringify(a) === JSON.stringify(b);

function Row({ active, icon, label, count, onClick }: { active: boolean; icon: ReactNode; label: string; count?: number; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors',
        active
          ? 'bg-accent-50 font-medium text-accent-700 dark:bg-accent-700/20 dark:text-accent-100'
          : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800/70',
      )}
    >
      <span className="shrink-0 opacity-80">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && count > 0 && <span className="text-xs text-zinc-400 tabular-nums">{count}</span>}
    </button>
  );
}

function Heading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-5 mb-1 flex items-center justify-between px-2.5">
      <span className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-500">{children}</span>
      {action}
    </div>
  );
}

export function Sidebar(p: SidebarProps) {
  const t = useT();
  const row = (f: Filter, icon: ReactNode, label: string, count?: number) => (
    <Row key={JSON.stringify(f)} active={!p.settingsActive && !p.healthActive && !p.sitesActive && same(p.filter, f)} icon={icon} label={label} count={count} onClick={() => p.onFilter(f)} />
  );
  return (
    <nav className="space-y-0.5 p-3">
      {row({ type: 'all' }, <Inbox size={16} />, t.all, p.counts.all)}
      {row({ type: 'favorites' }, <Star size={16} />, t.favorites, p.counts.favorites)}
      {row({ type: 'notes' }, <NotebookPen size={16} />, t.notesSection, p.counts.notes)}
      {row({ type: 'profiles' }, <IdCard size={16} />, t.profiles, p.counts.profiles)}
      {/* One row for all sites: the list itself has its own screen, however long it gets. */}
      <Row active={p.sitesActive} icon={<Globe size={16} />} label={t.sites} count={p.siteCount} onClick={p.onOpenSites} />
      <Heading
        action={
          <button onClick={p.onManageCategories} className="rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200" aria-label={t.manageCategories} title={t.manageCategories}>
            <Settings2 size={14} />
          </button>
        }
      >
        {t.categories}
      </Heading>
      {p.categories.map((c) => row({ type: 'category', id: c.id }, <FolderClosed size={16} />, c.name, p.counts.byCategory.get(c.id)))}
      {row({ type: 'category', id: null }, <FolderClosed size={16} className="opacity-50" />, t.uncategorized, p.counts.uncategorized)}
      <div className="space-y-0.5 pt-4">
        {row({ type: 'trash' }, <Trash2 size={16} />, t.trash, p.counts.trash)}
        <Row active={p.healthActive} icon={<ShieldCheck size={16} />} label={t.health} onClick={p.onOpenHealth} />
        <Row active={p.settingsActive} icon={<Settings size={16} />} label={t.settings} onClick={p.onOpenSettings} />
      </div>
    </nav>
  );
}
