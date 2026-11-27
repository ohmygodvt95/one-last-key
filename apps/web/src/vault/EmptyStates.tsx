import { Archive, FolderOpen, KeyRound, Puzzle, SearchX, Star, Tag, Trash2, Upload } from 'lucide-react';
import type { ReactNode } from 'react';
import { MARK_BOW, MARK_SHAFT } from '@my-password/ui/brand';
import { Button, EmptyState, Kbd, LogoMark } from '../components/ui';
import { useT } from '../i18n';
import { EXTENSION_URL } from '../links';
import type { Filter } from './filters';
import { KINDS, kindOfFilter } from './kinds';
import { type ShortcutAction, SHORTCUTS, shortcutKeys } from './shortcuts';

/** A vault drawn as a few item rows behind the key mark; coloured by tokens, so it follows the theme. */
function VaultIllustration() {
  return (
    <svg viewBox="0 0 240 150" className="w-60 max-w-full" aria-hidden="true">
      <rect x="34" y="14" width="172" height="34" rx="9" className="fill-surface-raised stroke-border" />
      <rect x="44" y="23" width="16" height="16" rx="5" className="fill-surface-hover" />
      <rect x="70" y="24" width="64" height="5" rx="2.5" className="fill-border-strong" opacity="0.7" />
      <rect x="70" y="34" width="96" height="4" rx="2" className="fill-border" />
      <rect x="20" y="58" width="200" height="38" rx="10" className="fill-surface-raised stroke-accent-border" />
      <rect x="31" y="68" width="18" height="18" rx="5.5" className="fill-accent-soft stroke-accent-border" />
      <rect x="60" y="69" width="78" height="6" rx="3" className="fill-border-strong" />
      <rect x="60" y="81" width="118" height="4" rx="2" className="fill-border" />
      <rect x="34" y="106" width="172" height="34" rx="9" className="fill-surface-raised stroke-border" />
      <rect x="44" y="115" width="16" height="16" rx="5" className="fill-surface-hover" />
      <rect x="70" y="116" width="52" height="5" rx="2.5" className="fill-border-strong" opacity="0.7" />
      <rect x="70" y="126" width="84" height="4" rx="2" className="fill-border" />
      <circle cx="190" cy="77" r="28" strokeWidth="4" className="fill-accent stroke-surface" />
      <g transform="translate(174 61)" className="fill-on-accent">
        <path fillRule="evenodd" d={MARK_BOW} />
        <path d={MARK_SHAFT} />
      </g>
    </svg>
  );
}

/** First run: the vault has nothing in it at all. Three ways to start. */
export function FirstRun({ onAdd, onImport }: { onAdd: () => void; onImport: () => void }) {
  const t = useT();
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-10 text-center">
      <VaultIllustration />
      <h2 className="mt-6 text-xl font-semibold tracking-tight">{t.firstRunTitle}</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-fg-muted">{t.firstRunBody}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Button onClick={onAdd}>
          <KeyRound size={16} /> {t.newLogin}
        </Button>
        <Button variant="secondary" onClick={onImport}>
          <Upload size={16} /> {t.importTitle}
        </Button>
        <a href={EXTENSION_URL} target="_blank" rel="noopener noreferrer" className="focus-ring inline-flex h-10 items-center gap-2 rounded-control px-4 text-sm font-medium text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg">
          <Puzzle size={16} /> {t.installExtension}
        </a>
      </div>
    </div>
  );
}

const HINTS: ShortcutAction[] = ['quickFind', 'search', 'new', 'next', 'help'];

/** The detail pane with nothing open: a quiet mark and the keys worth knowing. */
export function NoSelection() {
  const t = useT();
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <LogoMark size={44} className="text-border-strong" />
      <p className="mt-4 text-sm text-fg-muted">{t.selectItem}</p>
      <dl className="mt-6 grid grid-cols-[auto_auto] items-center gap-x-4 gap-y-2 text-left text-xs text-fg-subtle">
        {HINTS.map((a) => (
          <div key={a} className="contents">
            <dt className="flex justify-end gap-0.5">
              {(a === 'next' ? ['↑', '↓'] : shortcutKeys(a)).map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </dt>
            <dd>{a === 'next' ? t.shortcutMove : SHORTCUTS.find((s) => s.action === a)!.label(t)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Why the list is empty, and what to do about it. */
export function EmptyList({ filter, query, onAdd, onClearSearch }: { filter: Filter; query: string; onAdd?: () => void; onClearSearch: () => void }) {
  const t = useT();
  if (query.trim()) {
    return (
      <EmptyState icon={<SearchX size={22} />} title={t.noResults} description={t.noResultsFor(query.trim())}>
        <Button variant="secondary" size="sm" onClick={onClearSearch}>
          {t.clearSearch}
        </Button>
      </EmptyState>
    );
  }
  const kind = kindOfFilter(filter);
  let icon: ReactNode = <KeyRound size={22} />;
  let text = t.empty;
  let add: string | null = t.newLogin;
  if (kind) {
    const Icon = KINDS[kind].icon;
    icon = <Icon size={22} />;
    text = KINDS[kind].emptyText(t);
    add = KINDS[kind].newLabel(t);
  } else if (filter.type === 'favorites') {
    icon = <Star size={22} />;
    text = t.emptyFavorites;
    add = null;
  } else if (filter.type === 'trash') {
    icon = <Trash2 size={22} />;
    text = t.emptyTrash;
    add = null;
  } else if (filter.type === 'archive') {
    icon = <Archive size={22} />;
    text = t.emptyArchive;
    add = null;
  } else if (filter.type === 'tag') {
    icon = <Tag size={22} />;
    text = t.emptyTag;
  } else if (filter.type === 'category') {
    icon = <FolderOpen size={22} />;
    text = filter.id === null ? t.empty : t.emptyCategory;
  }
  return (
    <EmptyState icon={icon} title={text} className="py-14">
      {add && onAdd && (
        <Button variant="secondary" size="sm" onClick={onAdd}>
          {add}
        </Button>
      )}
    </EmptyState>
  );
}
