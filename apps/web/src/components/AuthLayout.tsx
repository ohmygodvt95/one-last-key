import type { ReactNode } from 'react';
import { useT } from '../i18n';
import { Preferences } from './Preferences';
import { Logo, cx } from './ui';

/** The page around the sign-in screens: logo and preferences on top, one centred column. */
export function AuthFrame({ children }: { children: ReactNode }) {
  const t = useT();
  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between px-4 py-3 sm:px-6">
        <Logo size={26} name={t.appName} />
        <Preferences />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-[8vh] pb-12">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

/**
 * The centred card of the sign-in screens. `top` sits above the title (an avatar), `lead` is one
 * quiet line under it; `shaking`
 * plays the "no" shake once — clear it in `onShakeEnd`.
 */
export function AuthLayout({ title, lead, children, footer, top, shaking, onShakeEnd }: { title: string; lead?: string; children: ReactNode; footer?: ReactNode; top?: ReactNode; shaking?: boolean; onShakeEnd?: () => void }) {
  return (
    <AuthFrame>
      <div onAnimationEnd={onShakeEnd} className={cx('rounded-dialog border bg-surface-raised p-6 shadow-raised sm:p-8', shaking && 'animate-shake')}>
        {top && <div className="mb-4 flex flex-col items-center text-center">{top}</div>}
        <h1 className={cx('text-xl font-semibold tracking-tight', lead ? 'mb-1' : 'mb-5', !!top && 'text-center')}>{title}</h1>
        {lead && <p className={cx('mb-5 text-sm text-fg-subtle', !!top && 'text-center')}>{lead}</p>}
        {children}
      </div>
      {footer && <div className="mt-4 text-center text-sm text-fg-subtle">{footer}</div>}
    </AuthFrame>
  );
}
