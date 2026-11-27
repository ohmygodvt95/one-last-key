import type { ReactNode } from 'react';
import { cx } from './cx';

/**
 * The frame of a detail pane: a header that stays put and a scrolling body of field groups.
 * Used for every item kind, in view and edit mode.
 */
export function DetailShell({ header, children, className, bodyClassName }: { header: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <div className={cx('flex h-full min-h-0 flex-col', className)}>
      {header}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={cx('mx-auto w-full max-w-2xl space-y-4 px-4 py-5 sm:px-6 sm:py-6', bodyClassName)}>{children}</div>
      </div>
    </div>
  );
}

/** The bar on top of a DetailShell: leading control (back), icon, title + subtitle, actions on the right. */
export function DetailHeader({ leading, icon, title, subtitle, actions }: { leading?: ReactNode; icon?: ReactNode; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex h-16 shrink-0 items-center gap-3 border-b bg-surface px-3 sm:px-5">
      {leading}
      {icon}
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-md leading-tight font-semibold text-fg">{title}</h2>
        {subtitle && <p className="mt-0.5 truncate text-xs text-fg-subtle">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
  );
}

/** A card of FieldRows separated by hairlines, with an optional caption above it. */
export function FieldGroup({ title, children, className }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      {title && <h3 className="mb-1.5 px-1 text-xs font-medium text-fg-subtle">{title}</h3>}
      <div className="divide-y overflow-hidden rounded-card border bg-surface-raised shadow-raised">{children}</div>
    </section>
  );
}

/**
 * One labelled value. With `onActivate` the whole row is a button (click or Enter anywhere on it,
 * typically to copy); `actions` are extra controls on the right that do not trigger it.
 * `hint` appears on hover/focus ("Copy"); `status` replaces it while set ("Copied").
 */
export function FieldRow({
  label,
  children,
  onActivate,
  activateLabel,
  actions,
  hint,
  status,
  below,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  onActivate?: () => void;
  /** Accessible name of the row button; required with `onActivate`. */
  activateLabel?: string;
  actions?: ReactNode;
  hint?: ReactNode;
  status?: ReactNode;
  /** Extra content under the value that is not part of the button (a meter, a countdown). */
  below?: ReactNode;
  className?: string;
}) {
  const body = (
    <>
      <span className="block text-xs text-fg-subtle">{label}</span>
      <span className="mt-0.5 block min-w-0 text-sm text-fg">{children}</span>
    </>
  );
  return (
    <div className={cx('group/row relative transition-colors', onActivate && 'hover:bg-surface-hover has-[:focus-visible]:bg-surface-hover', className)}>
      <div className="flex min-h-14 items-stretch">
        {onActivate ? (
          <button type="button" aria-label={activateLabel} onClick={onActivate} className="min-w-0 flex-1 cursor-pointer px-4 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
            {body}
          </button>
        ) : (
          <div className="min-w-0 flex-1 px-4 py-2.5">{body}</div>
        )}
        {(status || hint || actions) && (
          <div className="flex shrink-0 items-center gap-0.5 pr-2">
            {status ? (
              <span className="pointer-events-none px-1.5 text-xs font-medium text-success-text">{status}</span>
            ) : hint ? (
              <span aria-hidden="true" className="pointer-events-none px-1.5 text-xs font-medium text-fg-subtle opacity-0 transition-opacity group-hover/row:opacity-100 group-has-[:focus-visible]/row:opacity-100 max-sm:hidden">
                {hint}
              </span>
            ) : null}
            {actions}
          </div>
        )}
      </div>
      {below && <div className="-mt-1 px-4 pb-3">{below}</div>}
    </div>
  );
}

/**
 * A password (or any secret) in the mono face with digits and symbols in their own colours,
 * so look-alikes are told apart. The text content is exactly `value`.
 */
export function PasswordText({ value, className }: { value: string; className?: string }) {
  return (
    <span className={cx('font-mono break-all', className)}>
      {[...value].map((ch, i) => (
        <span key={i} className={/\p{Nd}/u.test(ch) ? 'text-accent-text' : /[\p{L}\p{M}]/u.test(ch) ? undefined : 'text-fg-subtle'}>
          {ch}
        </span>
      ))}
    </span>
  );
}

const STRENGTH_TONE = ['bg-danger', 'bg-danger', 'bg-warning', 'bg-success', 'bg-success'] as const;

/** A four-step strength meter for a 0–4 score (zxcvbn's scale) with its label. */
export function StrengthBar({ score, label, className }: { score: number; label: string; className?: string }) {
  const s = Math.max(0, Math.min(4, Math.round(score)));
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <span aria-hidden="true" className="flex gap-0.5">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cx('h-1 w-4 rounded-full', i <= Math.max(1, s) ? STRENGTH_TONE[s] : 'bg-border-strong/50')} />
        ))}
      </span>
      <span className="text-xs text-fg-subtle">{label}</span>
    </span>
  );
}
