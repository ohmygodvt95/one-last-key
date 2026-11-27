import { ItemAvatar, cx } from '../components/ui';
import { type ListData, kindOf } from './kinds';

/**
 * An item's picture: logins get a letter on a colour hashed from their site (so one site's
 * logins match); other kinds show their kind icon on a neutral tile.
 */
export function EntryIcon({ data, size = 32, className }: { data: ListData; size?: number; className?: string }) {
  const def = kindOf(data);
  const seed = def.avatarSeed(data);
  if (seed !== null) return <ItemAvatar name={data.name || seed || '?'} seed={seed || data.name} size={size} className={className} />;
  const Icon = def.icon;
  return (
    <span aria-hidden="true" className={cx('inline-flex shrink-0 items-center justify-center rounded-control bg-surface-sunken text-fg-muted ring-1 ring-border ring-inset', className)} style={{ width: size, height: size }}>
      <Icon size={Math.round(size * 0.5)} />
    </span>
  );
}
