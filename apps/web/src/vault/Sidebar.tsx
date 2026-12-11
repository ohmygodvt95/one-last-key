import { Archive, BookOpen, ChevronsUpDown, FolderClosed, FolderOpen, Globe, Inbox, Lock, Settings, Settings2, ShieldCheck, Star, Tag, Timer, Trash2, WandSparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton, LogoTile, Tooltip, cx } from '../components/ui';
import { useT } from '../i18n';
import { useSession } from '../session';
import { AccountMenu } from './AccountMenu';
import type { Filter } from './filters';
import { KINDS, KIND_ORDER } from './kinds';
import { type Route, sameRoute } from './route';
import type { VaultCounts } from './unified';

export type SidebarProps = {
  route: Route;
  onNavigate: (r: Route) => void;
  categories: { id: string; name: string }[];
  tags: { tag: string; count: number }[];
  siteCount: number;
  /** Items with a 2FA key (the Authenticator screen). */
  authCount: number;
  counts: VaultCounts;
  onManageCategories: () => void;
  onGenerator: () => void;
  onSync: () => void;
  onShortcuts: () => void;
  onTour: () => void;
};

function Row({ active, icon, label, count, onClick, tour }: { active?: boolean; icon: ReactNode; label: string; count?: number; onClick: () => void; /** The guided tour's name for this row. */ tour?: string }) {
  return (
    <button
      type="button"
      data-tour={tour}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'focus-ring flex h-8 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-sm transition-colors',
        active ? 'bg-accent-soft font-medium text-accent-text' : 'text-fg-muted hover:bg-surface-hover hover:text-fg',
      )}
    >
      <span className={cx('flex shrink-0', !active && 'text-fg-subtle')}>{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && count > 0 && <span className={cx('text-xs tabular-nums', active ? 'text-accent-text' : 'text-fg-subtle')}>{count}</span>}
    </button>
  );
}

function Heading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-5 mb-1 flex h-6 items-center justify-between pr-1 pl-2.5">
      <span className="text-2xs font-semibold tracking-wider text-fg-subtle uppercase">{children}</span>
      {action}
    </div>
  );
}

/**
 * The left column: account menu and lock on top, then where to look (all, favourites, health),
 * what kind, which category, which tag, then the archive and the trash; tools at the bottom.
 */
export function Sidebar(p: SidebarProps) {
  const t = useT();
  const s = useSession();
  const { route } = p;
  // A site's logins are still "Sites" in the sidebar.
  const inSites = route.view === 'sites' || (route.view === 'list' && route.filter.type === 'site');
  const list = (filter: Filter, icon: ReactNode, label: string, count?: number) => {
    const target: Route = { view: 'list', filter, itemId: null };
    const active = route.view === 'list' && sameRoute({ ...route, itemId: null }, target);
    return <Row key={JSON.stringify(filter)} active={active} icon={icon} label={label} count={count} onClick={() => p.onNavigate(target)} />;
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-1 p-2">
        <AccountMenu
          onSync={p.onSync}
          onShortcuts={p.onShortcuts}
          onSettings={() => p.onNavigate({ view: 'settings', section: null })}
          onGuide={() => p.onNavigate({ view: 'guide', section: null })}
          onTour={p.onTour}
          trigger={
            <button type="button" data-tour="account" aria-label={`${t.accountMenu}: ${s.account?.email ?? ''}`} className="focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-control p-1.5 text-left transition-colors hover:bg-surface-hover">
              <LogoTile size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm leading-tight font-semibold tracking-tight">{t.appName}</span>
                <span className="block truncate text-xs leading-tight text-fg-subtle">{s.account?.email}</span>
              </span>
              <ChevronsUpDown size={14} aria-hidden="true" className="shrink-0 text-fg-subtle" />
            </button>
          }
        />
        <IconButton label={t.lock} onClick={s.lock}>
          <Lock size={16} />
        </IconButton>
      </div>

      <nav aria-label={t.navigation} className="flex min-h-0 flex-1 flex-col">
        <div data-tour="nav" className="relative min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pt-1 pb-3">
          {list({ type: 'all' }, <Inbox size={16} />, t.all, p.counts.all)}
          {list({ type: 'favorites' }, <Star size={16} />, t.favorites, p.counts.favorites)}
          <Row active={route.view === 'health'} icon={<ShieldCheck size={16} />} label={t.health} tour="health" onClick={() => p.onNavigate({ view: 'health' })} />
          <Row active={route.view === 'authenticator'} icon={<Timer size={16} />} label={t.authenticator} count={p.authCount} tour="authenticator" onClick={() => p.onNavigate({ view: 'authenticator' })} />

          <Heading>{t.itemTypes}</Heading>
          {KIND_ORDER.map((k) => {
            const Icon = KINDS[k].icon;
            return list(KINDS[k].filter, <Icon size={16} />, KINDS[k].label(t), p.counts.byKind[k]);
          })}
          {/* One row for all sites: the list itself has its own screen, however long it gets. */}
          <Row active={inSites} icon={<Globe size={16} />} label={t.sites} count={p.siteCount} onClick={() => p.onNavigate({ view: 'sites' })} />

          <Heading
            action={
              <Tooltip label={t.manageCategories}>
                <button type="button" onClick={p.onManageCategories} className="focus-ring flex size-6 items-center justify-center rounded-md text-fg-subtle hover:bg-surface-hover hover:text-fg" aria-label={t.manageCategories}>
                  <Settings2 size={14} />
                </button>
              </Tooltip>
            }
          >
            {t.categories}
          </Heading>
          {p.categories.map((c) => list({ type: 'category', id: c.id }, <FolderClosed size={16} />, c.name, p.counts.byCategory.get(c.id)))}
          {list({ type: 'category', id: null }, <FolderOpen size={16} />, t.uncategorized, p.counts.uncategorized)}

          {p.tags.length > 0 && (
            <>
              <Heading>{t.tags}</Heading>
              {p.tags.map((x) => list({ type: 'tag', tag: x.tag }, <Tag size={16} />, x.tag, x.count))}
            </>
          )}

          <div className="space-y-0.5 pt-4">
            {list({ type: 'archive' }, <Archive size={16} />, t.archive, p.counts.archive)}
            {list({ type: 'trash' }, <Trash2 size={16} />, t.trash, p.counts.trash)}
          </div>
        </div>

        <div className="shrink-0 space-y-0.5 border-t p-2">
          <Row icon={<WandSparkles size={16} />} label={t.generator} onClick={p.onGenerator} />
          <Row active={route.view === 'guide'} icon={<BookOpen size={16} />} label={t.guide.title} tour="guide" onClick={() => p.onNavigate({ view: 'guide', section: null })} />
          <Row active={route.view === 'settings'} icon={<Settings size={16} />} label={t.settings} onClick={() => p.onNavigate({ view: 'settings', section: null })} />
        </div>
      </nav>
    </div>
  );
}
