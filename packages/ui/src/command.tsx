import { Dialog as RDialog } from 'radix-ui';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import { cx } from './cx';
import { Tooltip } from './tooltip';
import { Kbd } from './display';

export type CommandAction = { id: string; label: string; icon?: ReactNode; onSelect: () => void };

export type CommandItem = {
  id: string;
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Right-aligned extra (a shortcut hint, a badge). */
  trailing?: ReactNode;
  /** Enter or click. */
  onSelect: () => void;
  /** Secondary actions, reached with → (e.g. copy username, copy password). */
  actions?: CommandAction[];
  /** Plain-text name, used as the heading of the actions list. */
  name?: string;
};

export type CommandGroup = { id: string; heading?: string; items: CommandItem[] };

export type CommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Accessible name of the dialog and its input. */
  label: string;
  placeholder: string;
  query: string;
  onQueryChange: (q: string) => void;
  /** Already filtered and ordered by the caller. */
  groups: CommandGroup[];
  emptyText: string;
  /** Footer legend; each is the text next to its key cap. */
  hints: { navigate: string; select: string; actions: string; back: string; close: string };
  /** Accessible name of the "show actions" arrow on a row. */
  actionsLabel: string;
};

/**
 * A centred find-and-run box (Ctrl/Cmd+K): type to filter, ↑↓ to move, Enter to run,
 * → for an item's actions, ← or Esc to go back. The input is a combobox driving a listbox,
 * so focus stays in the field. The caller owns the query and the filtering.
 */
export function CommandPalette({ open, onOpenChange, label, placeholder, query, onQueryChange, groups, emptyText, hints, actionsLabel }: CommandPaletteProps) {
  const uid = useId();
  const items = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const [active, setActive] = useState(0);
  const [sub, setSub] = useState<{ item: CommandItem; active: number } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // A new query (or reopening) starts from the top.
  useEffect(() => {
    setActive(0);
    setSub(null);
  }, [query, open]);

  const count = sub ? sub.item.actions!.length : items.length;
  const index = sub ? sub.active : Math.min(active, Math.max(0, count - 1));
  const optionId = (i: number) => `${uid}-${sub ? 'a' : 'o'}-${i}`;

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [index, sub, groups]);

  const close = () => onOpenChange(false);
  const run = (fn: () => void) => {
    close();
    fn();
  };
  const move = (delta: number) => {
    if (count === 0) return;
    const next = (index + delta + count) % count;
    if (sub) setSub({ ...sub, active: next });
    else setActive(next);
  };
  const openActions = (item: CommandItem | undefined) => {
    if (item?.actions?.length) setSub({ item, active: 0 });
  };

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      move(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Home' && count) {
      e.preventDefault();
      if (sub) setSub({ ...sub, active: 0 });
      else setActive(0);
    } else if (e.key === 'End' && count) {
      e.preventDefault();
      if (sub) setSub({ ...sub, active: count - 1 });
      else setActive(count - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (sub) run(sub.item.actions![index]!.onSelect);
      else if (items[index]) run(items[index]!.onSelect);
    } else if (e.key === 'ArrowRight' && !sub && input.selectionStart === input.value.length && input.selectionEnd === input.value.length) {
      if (items[index]?.actions?.length) {
        e.preventDefault();
        openActions(items[index]);
      }
    } else if (sub && (e.key === 'ArrowLeft' || (e.key === 'Backspace' && input.value === ''))) {
      e.preventDefault();
      setSub(null);
    } else if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      close();
    }
  }

  const optionClass = (selected: boolean) =>
    cx('flex w-full cursor-default items-center gap-3 rounded-control px-2.5 py-2 text-left text-sm outline-none', selected ? 'bg-accent-soft text-fg' : 'text-fg');

  let n = -1;
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-50 animate-overlay-in bg-overlay" />
        <RDialog.Content
          aria-describedby={undefined}
          onEscapeKeyDown={(e) => {
            if (!sub) return;
            e.preventDefault();
            setSub(null);
          }}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            inputRef.current?.focus();
          }}
          className="fixed top-[12vh] left-1/2 z-50 flex max-h-[76vh] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 animate-dialog-in flex-col overflow-hidden rounded-dialog border bg-surface-raised text-fg shadow-overlay focus:outline-none"
        >
          <RDialog.Title className="sr-only">{label}</RDialog.Title>
          <div className="flex h-13 shrink-0 items-center gap-3 border-b px-4">
            <Search size={17} aria-hidden="true" className="shrink-0 text-fg-subtle" />
            <input
              ref={inputRef}
              role="combobox"
              aria-label={label}
              aria-expanded="true"
              aria-controls={`${uid}-list`}
              aria-activedescendant={count ? optionId(index) : undefined}
              aria-autocomplete="list"
              autoComplete="off"
              spellCheck={false}
              placeholder={placeholder}
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              onKeyDown={onKeyDown}
              className="h-full min-w-0 flex-1 bg-transparent text-md text-fg outline-none placeholder:text-fg-subtle"
            />
          </div>

          <div ref={listRef} id={`${uid}-list`} role="listbox" aria-label={sub ? sub.item.name ?? label : label} className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {sub ? (
              <>
                <button type="button" tabIndex={-1} onClick={() => setSub(null)} className="mb-1 flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-xs font-medium text-fg-subtle hover:text-fg">
                  <ChevronLeft size={14} aria-hidden="true" />
                  <span className="truncate">{sub.item.name ?? sub.item.title}</span>
                </button>
                {sub.item.actions!.map((a, i) => (
                  <div key={a.id} id={optionId(i)} role="option" aria-selected={i === index} onMouseMove={() => i !== index && setSub({ ...sub, active: i })} onClick={() => run(a.onSelect)} className={optionClass(i === index)}>
                    {a.icon && <span className="flex size-7 shrink-0 items-center justify-center text-fg-subtle">{a.icon}</span>}
                    <span className="min-w-0 flex-1 truncate">{a.label}</span>
                  </div>
                ))}
              </>
            ) : items.length === 0 ? (
              <p className="px-3 py-10 text-center text-sm text-fg-subtle">{emptyText}</p>
            ) : (
              groups
                .filter((g) => g.items.length > 0)
                .map((g) => (
                  <div key={g.id} role="group" aria-label={g.heading} className="mb-1 last:mb-0">
                    {g.heading && <div className="px-2.5 pt-2 pb-1 text-2xs font-semibold tracking-wider text-fg-subtle uppercase">{g.heading}</div>}
                    {g.items.map((item) => {
                      const i = ++n;
                      const selected = i === index;
                      return (
                        <div key={item.id} id={optionId(i)} role="option" aria-selected={selected} onMouseMove={() => !selected && setActive(i)} onClick={() => run(item.onSelect)} className={optionClass(selected)}>
                          {item.icon && <span className="flex shrink-0 items-center justify-center">{item.icon}</span>}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{item.title}</span>
                            {item.subtitle && <span className="block truncate text-xs text-fg-subtle">{item.subtitle}</span>}
                          </span>
                          {item.trailing}
                          {item.actions?.length ? (
                            <Tooltip label={actionsLabel} side="left">
                              <button
                                type="button"
                                tabIndex={-1}
                                aria-label={actionsLabel}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActive(i);
                                  openActions(item);
                                }}
                                className={cx('flex size-6 shrink-0 items-center justify-center rounded-md text-fg-subtle hover:bg-surface-hover hover:text-fg', !selected && 'opacity-0')}
                              >
                                <ChevronRight size={15} aria-hidden="true" />
                              </button>
                            </Tooltip>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ))
            )}
          </div>

          <div aria-hidden="true" className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t bg-surface-sunken px-4 py-2 text-xs text-fg-subtle">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              {hints.navigate}
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>↵</Kbd>
              {hints.select}
            </span>
            {sub ? (
              <span className="flex items-center gap-1.5">
                <Kbd>←</Kbd>
                {hints.back}
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Kbd>→</Kbd>
                {hints.actions}
              </span>
            )}
            <span className="ml-auto flex items-center gap-1.5">
              <Kbd>esc</Kbd>
              {hints.close}
            </span>
          </div>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
