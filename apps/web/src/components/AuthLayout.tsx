import type { ReactNode } from 'react';
import { useT } from '../i18n';
import { Preferences } from './Preferences';
import { Logo } from './ui';

export function AuthLayout({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  const t = useT();
  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between px-4 py-3 sm:px-6">
        <Logo size={26} name={t.appName} />
        <Preferences />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-[8vh] pb-12">
        <div className="w-full max-w-md">
          <div className="rounded-dialog border bg-surface-raised p-6 shadow-raised sm:p-8">
            <h1 className="mb-5 text-xl font-semibold tracking-tight">{title}</h1>
            {children}
          </div>
          {footer && <div className="mt-4 text-center text-sm text-fg-subtle">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
