import type { VaultStore } from '@my-password/core';
import { ArrowLeft, Download, ShieldCheck, Upload, UserRound } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { IconButton, cx } from '../components/ui';
import { useT } from '../i18n';
import { SETTINGS_SECTIONS, type SettingsSection, routePath } from '../vault/route';
import { AccountSection } from './AccountSection';
import { ExportSection } from './ExportSection';
import { ImportSection } from './ImportSection';
import { SecuritySection } from './SecuritySection';

const ICONS = { security: ShieldCheck, import: Upload, export: Download, account: UserRound } as const;

function Card({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-28 rounded-card border bg-surface-raised p-5 shadow-raised sm:p-6 lg:scroll-mt-6">
      {children}
    </div>
  );
}

/**
 * Settings on one scrolling page with a sub-navigation (Security, Import, Export, Account).
 * The links jump to a section and put it in the address (/settings/import), so a link or a
 * reload lands on it; the highlighted link follows the scroll position.
 */
export function SettingsView({ store, section, onSection, onBack }: { store: VaultStore; section: SettingsSection | null; onSection: (s: SettingsSection) => void; onBack: () => void }) {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<SettingsSection>(section ?? 'security');
  const labels: Record<SettingsSection, string> = { security: t.securityTitle, import: t.importTitle, export: t.exportTitle, account: t.accountTitle };
  const el = (s: SettingsSection) => root.current?.querySelector<HTMLElement>(`#settings-${s}`);

  // Land on the section named in the address.
  useEffect(() => {
    if (section) el(section)?.scrollIntoView?.({ block: 'start' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Highlight the section being read: the last one whose top has passed the upper part of the pane.
  const quiet = useRef(0);
  useEffect(() => {
    const pane = root.current?.closest('main');
    if (!pane) return;
    const onScroll = () => {
      if (Date.now() < quiet.current) return; // a link was just clicked: let the smooth scroll finish
      const top = pane.getBoundingClientRect().top;
      let current: SettingsSection = SETTINGS_SECTIONS[0];
      for (const s of SETTINGS_SECTIONS) {
        const node = el(s);
        if (node && node.getBoundingClientRect().top - top <= 140) current = s;
      }
      if (pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 4 && pane.scrollTop > 0) current = SETTINGS_SECTIONS[SETTINGS_SECTIONS.length - 1]!;
      setActive(current);
    };
    pane.addEventListener('scroll', onScroll, { passive: true });
    return () => pane.removeEventListener('scroll', onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const links = (className: string, linkClass: string) => (
    <div className={className}>
      {SETTINGS_SECTIONS.map((s) => {
        const Icon = ICONS[s];
        return (
          <a
            key={s}
            href={routePath({ view: 'settings', section: s })}
            aria-current={active === s ? 'true' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onSection(s);
              setActive(s);
              quiet.current = Date.now() + 700;
              el(s)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
            }}
            className={cx(
              'focus-ring flex h-8 shrink-0 items-center gap-2.5 rounded-control px-2.5 text-sm transition-colors',
              active === s ? 'bg-accent-soft font-medium text-accent-text' : 'text-fg-muted hover:bg-surface-hover hover:text-fg',
              linkClass,
            )}
          >
            <Icon size={16} aria-hidden="true" className={active === s ? undefined : 'text-fg-subtle'} />
            {labels[s]}
          </a>
        );
      })}
    </div>
  );

  return (
    <div ref={root} className="mx-auto w-full max-w-4xl px-4 pb-16 sm:px-8">
      <div className="sticky top-0 z-10 -mx-4 bg-surface/95 px-4 pt-5 backdrop-blur-sm sm:-mx-8 sm:px-8 lg:static lg:bg-transparent lg:pt-8 lg:backdrop-blur-none">
        <div className="flex items-center gap-1">
          <IconButton label={t.back} className="-ml-2 md:hidden" onClick={onBack}>
            <ArrowLeft size={18} />
          </IconButton>
          <h1 className="text-xl font-semibold tracking-tight">{t.settings}</h1>
        </div>
        {links('-mx-1 mt-3 flex gap-1 overflow-x-auto border-b px-1 pb-3 lg:hidden', '')}
      </div>
      <div className="mt-5 flex items-start gap-8 lg:mt-6">
        {links('sticky top-6 hidden w-44 shrink-0 space-y-0.5 lg:block', 'w-full')}
        <div className="min-w-0 flex-1 space-y-5">
          <Card id="settings-security">
            <SecuritySection />
          </Card>
          <Card id="settings-import">
            <ImportSection store={store} />
          </Card>
          <Card id="settings-export">
            <ExportSection store={store} />
          </Card>
          <Card id="settings-account">
            <AccountSection />
          </Card>
        </div>
      </div>
    </div>
  );
}
