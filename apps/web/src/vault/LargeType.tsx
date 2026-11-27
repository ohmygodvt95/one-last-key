import { Dialog, cx } from '../components/ui';
import { useT } from '../i18n';

/** A password spelled out big, one numbered cell per character, for reading aloud or typing on another device. */
export function LargeType({ value, open, onOpenChange }: { value: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.largeType} closeLabel={t.close} size="lg">
      <div data-testid="large-type" className="grid grid-cols-[repeat(auto-fill,2.5rem)] justify-center gap-y-2 pb-1">
        {[...value].map((ch, i) => (
          <span key={i} className={cx('flex flex-col items-center rounded-md py-1.5', i % 2 === 0 && 'bg-surface-sunken')}>
            <span className={cx('font-mono text-3xl leading-10', /\p{Nd}/u.test(ch) ? 'text-accent-text' : /[\p{L}\p{M}]/u.test(ch) ? 'text-fg' : 'text-fg-subtle')}>{ch === ' ' ? '␣' : ch}</span>
            <span className="text-2xs text-fg-subtle tabular-nums">{i + 1}</span>
          </span>
        ))}
      </div>
    </Dialog>
  );
}
