import { ArrowDownUp, Star } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { IconButton, Menu, MenuItem, MenuLabel, MenuSeparator, cx } from '../components/ui';
import { useT } from '../i18n';
import { type Prefs, setPref } from '../prefs';
import { EntryIcon } from './EntryIcon';
import { Highlight } from './highlight';
import { kindOf } from './kinds';
import { type Entry, groupByLetter } from './unified';

function Row({ entry, query, selected, compact, onSelect }: { entry: Entry; query: string; selected: boolean; compact: boolean; onSelect: () => void }) {
  const t = useT();
  const d = entry.item.data;
  const title = entry.title || kindOf(d).untitled(t);
  const second = entry.match ? (
    <>
      <span className="text-fg-subtle">{entry.match.label(t)}: </span>
      <Highlight text={entry.match.text} query={query} />
    </>
  ) : entry.subtitle ? (
    <Highlight text={entry.subtitle} query={query} />
  ) : (
    '—'
  );
  return (
    <li>
      <button
        type="button"
        data-entry-id={entry.item.id}
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className={cx(
          'relative flex w-full scroll-my-8 items-center gap-3 rounded-control px-2.5 text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
          compact ? 'h-row-compact' : 'h-row',
          selected ? 'bg-accent-soft' : 'hover:bg-surface-hover',
        )}
      >
        <EntryIcon data={d} size={compact ? 24 : 32} />
        {compact ? (
          <span className="flex min-w-0 flex-1 items-baseline gap-2">
            <span className={cx('max-w-[62%] shrink-0 truncate text-sm font-medium', !entry.title && 'text-fg-subtle')}>
              <Highlight text={title} query={entry.title ? query : ''} />
            </span>
            <span className="min-w-0 flex-1 truncate text-xs text-fg-subtle">{second}</span>
          </span>
        ) : (
          <span className="min-w-0 flex-1">
            <span className={cx('block truncate text-sm leading-5 font-medium', !entry.title && 'text-fg-subtle')}>
              <Highlight text={title} query={entry.title ? query : ''} />
            </span>
            <span className="block truncate text-xs leading-4 text-fg-subtle">{second}</span>
          </span>
        )}
        {'favorite' in d && d.favorite === true && <Star size={13} aria-hidden="true" className="shrink-0 fill-accent text-accent" />}
      </button>
    </li>
  );
}

/**
 * The middle column: a fixed header (what is listed, how many, sort/density) over the rows.
 * The header sits outside the `region` so the region holds nothing but item buttons.
 */
export function ListPane({
  title,
  lead,
  entries,
  query,
  selectedId,
  sort,
  density,
  onSelect,
  empty,
  regionLabel,
  className,
}: {
  title: string;
  /** Shown before the title (e.g. the way back from a site to the list of sites). */
  lead?: ReactNode;
  entries: Entry[];
  query: string;
  selectedId: string | null;
  sort: Prefs['sort'];
  density: Prefs['density'];
  onSelect: (id: string) => void;
  /** What to show instead of rows when there are none. */
  empty: ReactNode;
  regionLabel: string;
  className?: string;
}) {
  const t = useT();
  const compact = density === 'compact';
  const scroller = useRef<HTMLElement>(null);
  // Letter headings help scanning a long A–Z list; they mean nothing for search results or by-date order.
  const grouped = sort === 'name' && !query.trim();
  const groups = grouped ? groupByLetter(entries) : [{ letter: '', entries }];

  // Keep the selected row in view when it changes by keyboard, Back or quick find.
  useEffect(() => {
    if (!selectedId) return;
    scroller.current?.querySelector<HTMLElement>(`[data-entry-id="${CSS.escape(selectedId)}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedId, entries]);

  return (
    <div data-tour="list" className={cx('flex min-h-0 min-w-0 flex-col bg-surface-raised', className)}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b pr-2 pl-4">
        {lead}
        {/* Not a heading: the open item's name is the pane heading people (and tests) look for. */}
        <div className="min-w-0 truncate text-sm font-semibold">{title}</div>
        <span className="shrink-0 text-xs text-fg-subtle tabular-nums">{t.itemCount(entries.length)}</span>
        <Menu
          trigger={
            <IconButton label={t.viewOptions} className="ml-auto">
              <ArrowDownUp size={15} />
            </IconButton>
          }
        >
          <MenuLabel>{t.sortBy}</MenuLabel>
          <MenuItem checked={sort === 'name'} onSelect={() => setPref('sort', 'name')}>
            {t.sortName}
          </MenuItem>
          <MenuItem checked={sort === 'recent'} onSelect={() => setPref('sort', 'recent')}>
            {t.sortRecent}
          </MenuItem>
          <MenuSeparator />
          <MenuLabel>{t.density}</MenuLabel>
          <MenuItem checked={!compact} onSelect={() => setPref('density', 'comfortable')}>
            {t.densityComfortable}
          </MenuItem>
          <MenuItem checked={compact} onSelect={() => setPref('density', 'compact')}>
            {t.densityCompact}
          </MenuItem>
        </Menu>
      </div>
      <section ref={scroller} aria-label={regionLabel} className="relative min-h-0 flex-1 overflow-y-auto">
        {entries.length === 0 ? (
          empty
        ) : (
          <div className="px-2 pb-3">
            {groups.map((g) => (
              <div key={g.letter}>
                {grouped ? (
                  <div aria-hidden="true" className="sticky top-0 z-10 -mx-2 bg-surface-raised px-4.5 pt-2.5 pb-1 text-2xs font-semibold text-fg-subtle">
                    {g.letter}
                  </div>
                ) : (
                  <div className="h-2" />
                )}
                <ul className="space-y-px">
                  {g.entries.map((e) => (
                    <Row key={e.item.id} entry={e} query={query} selected={e.item.id === selectedId} compact={compact} onSelect={() => onSelect(e.item.id)} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
