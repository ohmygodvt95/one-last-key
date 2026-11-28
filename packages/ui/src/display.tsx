import { LoaderCircle } from 'lucide-react';
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { BRAND_GOLD, BRAND_INK, MARK_BOW, MARK_SHAFT } from './brand';
import { cx } from './cx';

/** The bare key mark in the current text colour (`text-accent` for the brass key). */
export function LogoMark({ size = 24, className, title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={cx('shrink-0', className)} fill="currentColor" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path fillRule="evenodd" d={MARK_BOW} />
      <path d={MARK_SHAFT} />
    </svg>
  );
}

/** The app icon: brass key on an ink tile. Looks the same in both themes. */
export function LogoTile({ size = 24, className, title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={cx('shrink-0', className)} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <rect width="32" height="32" rx="7" fill={BRAND_INK} />
      <g fill={BRAND_GOLD} transform="translate(4.16 4.16) scale(0.74)">
        <path fillRule="evenodd" d={MARK_BOW} />
        <path d={MARK_SHAFT} />
      </g>
    </svg>
  );
}

/** Tile plus wordmark. The wordmark is real text, so it is the accessible name. */
export function Logo({ size = 24, name = 'One Last Key', className }: { size?: number; name?: string; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2 font-semibold tracking-tight text-fg', className)}>
      <LogoTile size={size} />
      <span>{name}</span>
    </span>
  );
}

export type Tone = 'neutral' | 'accent' | 'danger' | 'warning' | 'success';

const badgeTones: Record<Tone, string> = {
  neutral: 'bg-surface-sunken text-fg-muted',
  accent: 'bg-accent-soft text-accent-text',
  danger: 'bg-danger-soft text-danger-text',
  warning: 'bg-warning-soft text-warning-text',
  success: 'bg-success-soft text-success-text',
};

/** Small label or count. Severity tones are for warnings only. */
export function Badge({ tone = 'neutral', className, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return <span className={cx('inline-flex h-5 min-w-5 items-center justify-center gap-1 rounded-full px-1.5 text-2xs font-medium tabular-nums', badgeTones[tone], className)} {...rest} />;
}

/** A keyboard key, e.g. <Kbd>Ctrl</Kbd><Kbd>K</Kbd>. `tone="inverse"` is for keys on an inverse surface (tooltips). */
export function Kbd({ className, tone = 'default', ...rest }: HTMLAttributes<HTMLElement> & { tone?: 'default' | 'inverse' }) {
  return (
    <kbd
      className={cx(
        'inline-flex h-5 min-w-5 items-center justify-center rounded border px-1 font-sans text-2xs font-medium',
        tone === 'inverse' ? 'border-fg-inverse/30 bg-fg-inverse/10 text-fg-inverse' : 'border-b-2 bg-surface-raised text-fg-muted',
        className,
      )}
      {...rest}
    />
  );
}

/** Backgrounds for ItemAvatar; white text reaches AA on each (see display.test.tsx). */
export const AVATAR_COLORS = ['#3d5a8c', '#2c6e68', '#75508a', '#8c4a52', '#586a2e', '#80601c', '#4a5568', '#2d6a8f'] as const;

export function avatarColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length]!;
}

/** An item's avatar: its first letter on a colour hashed from `seed` (default: the name). Never loads a remote favicon. */
export function ItemAvatar({ name, seed, size = 32, className }: { name: string; seed?: string; size?: number; className?: string }) {
  const letter = [...name.trim()][0]?.toUpperCase() ?? '?';
  return (
    <span
      aria-hidden="true"
      className={cx('inline-flex shrink-0 items-center justify-center rounded-control font-semibold text-white select-none', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.44), backgroundColor: avatarColor(seed ?? name) }}
    >
      {letter}
    </span>
  );
}

/** Centred placeholder for an empty list or pane; pass buttons as children. */
export function EmptyState({ icon, title, description, children, className }: { icon?: ReactNode; title: string; description?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      {icon && <div className="mb-4 flex size-12 items-center justify-center rounded-card bg-surface-sunken text-fg-subtle">{icon}</div>}
      <p className="text-md font-semibold text-fg">{title}</p>
      {description && <div className="mt-1 max-w-sm text-sm text-fg-muted">{description}</div>}
      {children && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  );
}

/** A pulsing block; size it with classes (`h-4 w-32`). */
export function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div aria-hidden="true" style={style} className={cx('animate-skeleton rounded-control bg-surface-hover', className)} />;
}

/** Placeholder list rows while a list loads. `label` is announced to screen readers. */
export function SkeletonRows({ count = 6, label, className }: { count?: number; label: string; className?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={className}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex h-row items-center gap-3 px-3">
          <Skeleton className="size-8" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3 w-2/5" />
            <Skeleton className="h-2.5 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Busy indicator. With a `label` it is announced; without one it is decorative. */
export function Spinner({ size = 16, label, className }: { size?: number; label?: string; className?: string }) {
  return (
    <span role={label ? 'status' : undefined} aria-label={label} className={cx('inline-flex', className)}>
      <LoaderCircle size={size} className="animate-spin" aria-hidden="true" />
    </span>
  );
}
