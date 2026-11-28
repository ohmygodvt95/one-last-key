import { BookOpen } from 'lucide-react';
import { Button, Dialog, Kbd, cx } from '../components/ui';
import { useT } from '../i18n';
import { SHORTCUTS, shortcutKeys } from './shortcuts';

const GROUPS = ['general', 'list', 'item'] as const;

/** Every shortcut in SHORTCUTS, grouped. The one table behind the "?" dialog and the user guide. */
export function ShortcutList({ className }: { className?: string }) {
  const t = useT();
  return (
    <div className={cx('grid gap-x-10 gap-y-6 sm:grid-cols-2', className)}>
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
  );
}

/** The cheat sheet behind "?", with the way on to the full guide. */
export function ShortcutsDialog({ open, onOpenChange, onGuide }: { open: boolean; onOpenChange: (o: boolean) => void; onGuide?: () => void }) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.shortcuts} closeLabel={t.close} size="lg">
      <ShortcutList />
      {onGuide && (
        <div className="mt-5 flex justify-end border-t pt-4">
          <Button variant="ghost" size="sm" onClick={onGuide}>
            <BookOpen size={15} /> {t.guide.title}
          </Button>
        </div>
      )}
    </Dialog>
  );
}
