import { DEFAULT_AUTO_LOCK_MINUTES } from '@my-password/core';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Copy,
  Download,
  FolderClosed,
  Keyboard,
  KeyRound,
  Lock,
  type LucideIcon,
  Puzzle,
  RefreshCw,
  Rocket,
  Search,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Tag,
  Tags,
  Timer,
  Trash2,
  Upload,
  WandSparkles,
} from 'lucide-react';
import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, EmptyState, IconButton, ItemAvatar, Kbd, LogoMark, PasswordText, SearchInput, Select, StrengthBar, cx } from '../components/ui';
import { type Dict, useT } from '../i18n';
import { EXTENSION_URL } from '../links';
import { ShortcutList } from '../vault/ShortcutsDialog';
import { fold } from '../vault/filters';
import { Highlight } from '../vault/highlight';
import { KINDS, KIND_ORDER } from '../vault/kinds';
import { GUIDE_SECTIONS, type GuideSection, type Route, routePath } from '../vault/route';
import { SHORTCUTS, type ShortcutAction, shortcutKeys } from '../vault/shortcuts';
import type { GuideSectionText, GuideTopic } from './content';

const ICONS: Record<GuideSection, LucideIcon> = {
  start: Rocket,
  items: KeyRound,
  organize: Tags,
  search: Search,
  shortcuts: Keyboard,
  generator: WandSparkles,
  health: ShieldCheck,
  '2fa': Smartphone,
  archive: Archive,
  'import-export': Upload,
  extension: Puzzle,
  security: Lock,
  sync: RefreshCw,
};

const TOKEN = /\{k:(\w+)\}/g;
const isAction = (name: string): name is ShortcutAction => SHORTCUTS.some((s) => s.action === name);

/** Guide text as plain words (what the filter searches): `{k:new}` becomes the key itself. */
export function plainGuideText(text: string): string {
  return text.replace(TOKEN, (_, name: string) => (isAction(name) ? shortcutKeys(name).join('+') : ''));
}

/** Guide text for the page: `{k:action}` becomes key caps from SHORTCUTS, the rest is highlighted against the filter. */
export function GuideText({ text, query = '' }: { text: string; query?: string }) {
  const parts = text.split(TOKEN); // odd indexes are action names
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 0 ? (
          <Highlight key={i} text={part} query={query} />
        ) : isAction(part) ? (
          <span key={i} className="mx-0.5 inline-flex gap-0.5 align-[1px] whitespace-nowrap">
            {shortcutKeys(part).map((k) => (
              <Kbd key={k}>{k}</Kbd>
            ))}
          </span>
        ) : null,
      )}
    </>
  );
}

const matches = (q: string, ...texts: (string | undefined)[]) => texts.some((x) => x !== undefined && fold(plainGuideText(x)).includes(q));

/** The topics of a section that match the filter: all of them when the section's own title or lead matches. */
export function matchingTopics(section: GuideSectionText, query: string): GuideTopic[] {
  const q = fold(query.trim());
  if (!q || matches(q, section.title, section.lead)) return section.topics;
  return section.topics.filter((topic) => matches(q, topic.title, topic.note, ...topic.steps));
}

export type GuideActions = {
  go: (r: Route) => void;
  startTour: () => void;
  quickFind: () => void;
  generator: () => void;
  sync: () => void;
};

// --- Illustrations: small pictures made of the real components, for looking at only ----------

function Picture({ children, className }: { children: ReactNode; className?: string }) {
  const t = useT();
  return (
    <div role="img" aria-label={t.guide.illus.example} className={cx('pointer-events-none flex flex-wrap items-center gap-2 rounded-control border border-dashed bg-surface px-3 py-3 select-none', className)}>
      {children}
    </div>
  );
}

function Chip({ icon: Icon, children, sub, accent }: { icon: LucideIcon; children: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-2 rounded-control border px-2.5 py-1.5 text-xs font-medium', accent ? 'border-accent-border bg-accent-soft text-accent-text' : 'bg-surface-raised text-fg')}>
      <Icon size={15} aria-hidden="true" className={accent ? undefined : 'text-fg-subtle'} />
      <span>
        {children}
        {sub && <span className={cx('block text-2xs font-normal', accent ? undefined : 'text-fg-subtle')}>{sub}</span>}
      </span>
    </span>
  );
}

const Then = () => <ArrowRight size={14} aria-hidden="true" className="shrink-0 text-fg-subtle" />;

function Illustration({ id, t }: { id: GuideSection; t: Dict }) {
  const g = t.guide.illus;
  switch (id) {
    case 'start':
      return (
        <Picture>
          <Chip icon={KeyRound}>{g.masterPassword}</Chip>
          <Then />
          <Chip icon={Lock} accent>
            {t.unlock}
          </Chip>
          <Then />
          <span className="inline-flex items-center gap-2 text-xs font-medium text-fg">
            <LogoMark size={22} className="text-accent" /> {g.vault}
          </span>
        </Picture>
      );
    case 'items':
      return (
        <Picture>
          {KIND_ORDER.map((k) => (
            <Chip key={k} icon={KINDS[k].icon}>
              {t.kindNames[k]}
            </Chip>
          ))}
        </Picture>
      );
    case 'organize':
      return (
        <Picture>
          <Chip icon={FolderClosed}>{g.exampleCategory}</Chip>
          <Badge tone="accent" className="h-6 px-2">
            <Tag size={11} aria-hidden="true" /> {g.exampleTag1}
          </Badge>
          <Badge tone="accent" className="h-6 px-2">
            <Tag size={11} aria-hidden="true" /> {g.exampleTag2}
          </Badge>
          <Star size={16} aria-hidden="true" className="fill-accent text-accent" />
        </Picture>
      );
    case 'search':
      return (
        <Picture>
          <span className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-control border bg-surface-sunken px-3 text-sm text-fg-subtle">
            <Search size={15} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{t.quickFindPlaceholder}</span>
            <span className="flex gap-0.5">
              {shortcutKeys('quickFind').map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </span>
          </span>
        </Picture>
      );
    case 'generator':
      return (
        <Picture className="justify-between">
          <PasswordText value="vK7#mq2-Lw9!xTz4" className="text-sm" />
          <StrengthBar score={4} label={t.strength[4]!} />
        </Picture>
      );
    case 'health':
      return (
        <Picture>
          <Badge tone="danger" className="h-6 px-2">
            {t.healthBreached}
          </Badge>
          <Badge tone="danger" className="h-6 px-2">
            {t.healthWeak}
          </Badge>
          <Badge tone="warning" className="h-6 px-2">
            {t.healthReused}
          </Badge>
          <Badge tone="warning" className="h-6 px-2">
            {t.healthOld}
          </Badge>
        </Picture>
      );
    case '2fa':
      return (
        <Picture className="justify-between">
          <span>
            <span className="block text-xs text-fg-subtle">{t.totpCode}</span>
            <span className="font-mono text-lg tracking-widest text-fg tabular-nums">482 913</span>
          </span>
          <span className="flex items-center gap-1.5 text-xs text-fg-subtle tabular-nums">
            <svg viewBox="0 0 20 20" className="size-5 -rotate-90" aria-hidden="true">
              <circle cx="10" cy="10" r="8" fill="none" strokeWidth="2.5" className="stroke-border" />
              <circle cx="10" cy="10" r="8" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="30 50.3" className="stroke-accent" />
            </svg>
            18
          </span>
        </Picture>
      );
    case 'archive':
      return (
        <Picture>
          <Chip icon={Copy}>{t.duplicate}</Chip>
          <Chip icon={Archive}>{t.archive}</Chip>
          <Chip icon={Trash2}>{t.moveToTrash}</Chip>
        </Picture>
      );
    case 'import-export':
      return (
        <Picture>
          {Object.values(t.sourceNames).map((name) => (
            <Badge key={name} className="h-6 px-2">
              {name}
            </Badge>
          ))}
        </Picture>
      );
    case 'extension':
      return (
        <Picture>
          <span className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-control border border-border-strong bg-surface-raised pr-2 pl-3 text-sm text-fg-subtle">
            <span className="min-w-0 flex-1 truncate">{t.username}</span>
            <LogoMark size={18} className="text-accent" title={g.fieldIcon} />
          </span>
          <span className="flex min-w-0 items-center gap-2 rounded-control border bg-surface-raised px-2 py-1.5">
            <ItemAvatar name={g.exampleSite} size={24} />
            <span className="min-w-0 text-xs">
              <span className="block truncate font-medium text-fg">{g.exampleSite}</span>
              <span className="block truncate text-fg-subtle">lan@example.com</span>
            </span>
          </span>
        </Picture>
      );
    case 'security':
      return (
        <Picture>
          <Chip icon={Timer} sub={t.minutes(DEFAULT_AUTO_LOCK_MINUTES)}>
            {g.autoLockAfter}
          </Chip>
          <Then />
          <Chip icon={Lock} accent>
            {t.lock}
          </Chip>
        </Picture>
      );
    case 'sync':
      return (
        <Picture>
          <Chip icon={Smartphone} sub={g.readable}>
            {g.yourDevice}
          </Chip>
          <Then />
          <Chip icon={Lock} accent>
            {g.encrypt}
          </Chip>
          <Then />
          <Chip icon={Server} sub={g.ciphertextOnly}>
            {g.server}
          </Chip>
        </Picture>
      );
    default:
      return null;
  }
}

/** Buttons that take the reader straight to what a section describes. */
function SectionActions({ id, t, a }: { id: GuideSection; t: Dict; a: GuideActions }) {
  const open = (label: string, onClick: () => void, icon?: ReactNode) => (
    <Button key={label} variant="secondary" size="sm" onClick={onClick}>
      {icon}
      {t.guide.open(label)}
    </Button>
  );
  const security = () => a.go({ view: 'settings', section: 'security' });
  let buttons: ReactNode[] = [];
  switch (id) {
    case 'start':
    case 'security':
      buttons = [open(t.securityTitle, security)];
      break;
    case 'search':
      buttons = [open(t.quickFind, a.quickFind)];
      break;
    case 'generator':
      buttons = [open(t.generator, a.generator)];
      break;
    case 'health':
      buttons = [open(t.health, () => a.go({ view: 'health' })), open(t.securityTitle, security)];
      break;
    case 'archive':
      buttons = [open(t.archive, () => a.go({ view: 'list', filter: { type: 'archive' }, itemId: null })), open(t.trash, () => a.go({ view: 'list', filter: { type: 'trash' }, itemId: null }))];
      break;
    case 'import-export':
      buttons = [open(t.importTitle, () => a.go({ view: 'settings', section: 'import' }), <Upload size={14} />), open(t.exportTitle, () => a.go({ view: 'settings', section: 'export' }), <Download size={14} />)];
      break;
    case 'extension':
      buttons = [
        <a key="ext" href={EXTENSION_URL} target="_blank" rel="noopener noreferrer" className="focus-ring inline-flex h-8 items-center gap-2 rounded-control border border-border-strong bg-surface-raised px-2.5 text-sm font-medium text-fg transition-colors hover:bg-surface-hover">
          <Puzzle size={14} /> {t.installExtension}
        </a>,
      ];
      break;
    case 'sync':
      buttons = [
        <Button key="sync" variant="secondary" size="sm" onClick={a.sync}>
          <RefreshCw size={14} /> {t.sync}
        </Button>,
      ];
      break;
    default:
      return null;
  }
  return <div className="mt-5 flex flex-wrap gap-2">{buttons}</div>;
}

/**
 * The user guide: one scrolling page of task-oriented sections with a section list (sticky beside
 * the text on a wide screen, a picker on a narrow one) and a filter over all of it.
 * Each section has an address (/guide/health): picking one is a history step, so Back returns to
 * the previous section and a link or reload lands on it. The words are in guide/content.ts.
 */
export function GuideView({ section, onSection, onBack, actions }: { section: GuideSection | null; onSection: (s: GuideSection) => void; onBack: () => void; actions: GuideActions }) {
  const t = useT();
  const g = t.guide;
  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<GuideSection>(section ?? GUIDE_SECTIONS[0]);
  const el = (s: GuideSection) => root.current?.querySelector<HTMLElement>(`#guide-${CSS.escape(s)}`);

  const shown = useMemo(() => GUIDE_SECTIONS.map((id) => ({ id, text: g.sections[id], topics: matchingTopics(g.sections[id], query) })).filter((s) => s.topics.length > 0), [g, query]);
  const filtering = query.trim() !== '';
  const topicCount = shown.reduce((n, s) => n + s.topics.length, 0);

  // Where to scroll once the page shows it (a link was pressed, the address changed, the filter was cleared).
  const pending = useRef<{ to: GuideSection | 'top'; smooth: boolean } | null>(section ? { to: section, smooth: false } : null);
  const quiet = useRef(0);
  useEffect(() => {
    const p = pending.current;
    if (!p) return;
    const pane = root.current?.closest('main');
    if (p.to === 'top') pane?.scrollTo?.({ top: 0, behavior: p.smooth ? 'smooth' : 'auto' });
    else {
      const node = el(p.to);
      if (!node) return; // filtered out for now
      quiet.current = Date.now() + 700;
      node.scrollIntoView?.({ behavior: p.smooth ? 'smooth' : 'auto', block: 'start' });
      setActive(p.to);
    }
    pending.current = null;
  });

  // Follow the address: Back and Forward move between sections.
  const first = useRef(true);
  const [, rerender] = useState(0);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    pending.current = { to: section ?? 'top', smooth: false };
    setQuery('');
    if (!section) setActive(GUIDE_SECTIONS[0]);
    rerender((n) => n + 1); // the scroll happens once the page shows the section (see above)
  }, [section]);

  // Highlight the section being read: the last one whose top has passed the upper part of the pane.
  useEffect(() => {
    const pane = root.current?.closest('main');
    if (!pane) return;
    const onScroll = () => {
      if (Date.now() < quiet.current) return; // a link was just pressed: let the scroll finish
      const top = pane.getBoundingClientRect().top;
      let current: GuideSection | null = null;
      for (const s of GUIDE_SECTIONS) {
        const node = el(s);
        if (!node) continue;
        current ??= s;
        if (node.getBoundingClientRect().top - top <= 200) current = s;
      }
      if (current) setActive(current);
    };
    pane.addEventListener('scroll', onScroll, { passive: true });
    return () => pane.removeEventListener('scroll', onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Results always start at the top of the page. */
  const filter = (value: string) => {
    setQuery(value);
    root.current?.closest('main')?.scrollTo?.({ top: 0 });
  };

  const jump = (s: GuideSection) => {
    setQuery('');
    setActive(s);
    pending.current = { to: s, smooth: true };
    onSection(s);
  };

  return (
    <div ref={root} className="mx-auto w-full max-w-5xl px-4 pb-24 sm:px-8">
      <div className="sticky top-0 z-10 -mx-4 border-b bg-surface px-4 pt-5 pb-3 sm:-mx-8 sm:px-8 lg:pt-8">
        <div className="flex items-center gap-1">
          <IconButton label={t.back} className="-ml-2 md:hidden" onClick={onBack}>
            <ArrowLeft size={18} />
          </IconButton>
          <h1 className="text-xl font-semibold tracking-tight">{g.title}</h1>
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <SearchInput value={query} onValueChange={filter} placeholder={g.search} aria-label={g.search} clearLabel={g.clearSearch} className="min-w-0 flex-1 lg:max-w-md" onKeyDown={(e) => e.key === 'Escape' && query && (e.stopPropagation(), setQuery(''))} />
          <Select
            aria-label={g.sectionsLabel}
            className="sm:w-64 lg:hidden"
            size="sm"
            value={active}
            onChange={(e) => jump(e.target.value as GuideSection)}
            options={GUIDE_SECTIONS.map((s) => ({ value: s, label: g.sections[s].title }))}
          />
        </div>
      </div>

      <div className="mt-6 flex items-start gap-10">
        <nav aria-label={g.sectionsLabel} className="sticky top-36 hidden max-h-[calc(100vh-14rem)] w-60 shrink-0 space-y-0.5 overflow-y-auto lg:block">
          {GUIDE_SECTIONS.map((s) => {
            const Icon = ICONS[s];
            const on = active === s && !filtering;
            const hit = !filtering || shown.some((x) => x.id === s);
            return (
              <a
                key={s}
                href={routePath({ view: 'guide', section: s })}
                aria-current={on ? 'true' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  jump(s);
                }}
                className={cx(
                  'focus-ring flex min-h-8 items-center gap-2.5 rounded-control px-2.5 py-1.5 text-sm leading-snug transition-colors',
                  on ? 'bg-accent-soft font-medium text-accent-text' : 'text-fg-muted hover:bg-surface-hover hover:text-fg',
                  !hit && 'opacity-45',
                )}
              >
                <Icon size={16} aria-hidden="true" className={cx('shrink-0', !on && 'text-fg-subtle')} />
                {g.sections[s].title}
              </a>
            );
          })}
        </nav>

        <div className="min-w-0 max-w-2xl flex-1 space-y-5">
          {!filtering && (
            <>
              <p className="text-md leading-relaxed text-fg-muted">{g.intro}</p>
              <div className="flex flex-col gap-4 rounded-card border border-accent-border bg-accent-soft p-5 sm:flex-row sm:items-center">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent text-on-accent">
                  <Sparkles size={20} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-md font-semibold text-fg">{g.tourTitle}</h2>
                  <p className="mt-0.5 text-sm text-fg-muted">{g.tourBody}</p>
                </div>
                <Button className="shrink-0" onClick={actions.startTour}>
                  {g.startTour}
                </Button>
              </div>
            </>
          )}
          {filtering && shown.length > 0 && (
            <p role="status" className="text-sm text-fg-subtle">
              {g.resultCount(topicCount)}
            </p>
          )}
          {filtering && shown.length === 0 && (
            <EmptyState icon={<BookOpen size={22} />} title={g.noResults(query.trim())} description={g.noResultsHint}>
              <Button variant="secondary" onClick={() => setQuery('')}>
                {g.showAll}
              </Button>
            </EmptyState>
          )}

          {shown.map(({ id, text, topics }) => {
            const Icon = ICONS[id];
            return (
              <section key={id} id={`guide-${id}`} aria-labelledby={`guide-${id}-title`} className="scroll-mt-44 rounded-card border bg-surface-raised p-5 shadow-raised sm:scroll-mt-36 sm:p-6 lg:scroll-mt-40">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-sunken text-fg-muted">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 id={`guide-${id}-title`} className="text-lg leading-snug font-semibold tracking-tight">
                      <Highlight text={text.title} query={query} />
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-fg-muted">
                      <GuideText text={text.lead} query={query} />
                    </p>
                  </div>
                </div>

                {!filtering && (
                  <div className="mt-4">
                    <Illustration id={id} t={t} />
                  </div>
                )}
                {id === 'shortcuts' && !filtering && <ShortcutList className="mt-5" />}

                <div className="mt-5 space-y-5">
                  {topics.map((topic) => (
                    <Fragment key={topic.title}>
                      <div>
                        <h3 className="text-sm font-semibold text-fg">
                          <Highlight text={topic.title} query={query} />
                        </h3>
                        <ol className="mt-2 space-y-2">
                          {topic.steps.map((step, i) => (
                            <li key={i} className="flex gap-3 text-sm leading-relaxed text-fg-muted">
                              {topic.steps.length > 1 ? (
                                <span aria-hidden="true" className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-2xs font-semibold text-fg-muted tabular-nums">
                                  {i + 1}
                                </span>
                              ) : (
                                <span aria-hidden="true" className="mt-2.5 ml-2 size-1 shrink-0 rounded-full bg-border-strong" />
                              )}
                              <span className="min-w-0">
                                <GuideText text={step} query={query} />
                              </span>
                            </li>
                          ))}
                        </ol>
                        {topic.note && (
                          <p className="mt-3 rounded-control border-l-2 border-accent bg-surface px-3 py-2 text-ui leading-relaxed text-fg-muted">
                            <GuideText text={topic.note} query={query} />
                          </p>
                        )}
                      </div>
                    </Fragment>
                  ))}
                </div>
                <SectionActions id={id} t={t} a={actions} />
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
