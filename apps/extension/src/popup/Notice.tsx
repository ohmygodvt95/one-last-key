import { Tooltip, cx } from '@my-password/ui';
import { CircleAlert, TriangleAlert, WifiOff, X } from 'lucide-react';
import type { ReactNode } from 'react';

/** An inline message at the top of a screen; with `onDismiss` it can be closed. Errors are announced. */
export function Notice({ tone = 'error', children, onDismiss, dismissLabel }: { tone?: 'error' | 'offline' | 'warning'; children: ReactNode; onDismiss?: () => void; dismissLabel?: string }) {
  const Icon = tone === 'error' ? CircleAlert : tone === 'warning' ? TriangleAlert : WifiOff;
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={cx('mp-fade flex items-start gap-2 rounded-control border py-2 pr-1.5 pl-2.5 text-ui', tone === 'error' ? 'border-danger-border bg-danger-soft text-danger-text' : 'border-warning-border bg-warning-soft text-warning-text')}
    >
      <Icon size={15} aria-hidden className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 py-px">{children}</div>
      {onDismiss && (
        <Tooltip label={dismissLabel} align="end">
          <button type="button" aria-label={dismissLabel} onClick={onDismiss} className="focus-ring -my-0.5 flex size-6 shrink-0 items-center justify-center rounded-md opacity-70 hover:opacity-100">
            <X size={14} />
          </button>
        </Tooltip>
      )}
    </div>
  );
}
