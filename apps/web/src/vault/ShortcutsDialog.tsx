import { Dialog, Kbd } from '../components/ui';
import { useT } from '../i18n';
import { SHORTCUTS, shortcutKeys } from './shortcuts';

const GROUPS = ['general', 'list', 'item'] as const;

/** The cheat sheet behind "?": every shortcut in SHORTCUTS, grouped. */
export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.shortcuts} closeLabel={t.close} size="lg">
      <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
        {GROUPS.map((g) => (
          <section key={g} className={g === 'general' ? 'sm:row-span-2' : undefined}>
            <h3 className="mb-2 text-2xs font-semibold tracking-wider text-fg-subtle uppercase">{t.shortcutGroups[g]}</h3>
            <dl className="divide-y">
              {SHORTCUTS.filter((s) => s.group === g).map((s) => (
                <div key={s.action} className="flex h-9 items-center justify-between gap-4">
                  <dt className="truncate text-sm text-fg">{s.label(t)}</dt>
                  <dd className="flex shrink-0 gap-1">
                    {shortcutKeys(s.action).map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
