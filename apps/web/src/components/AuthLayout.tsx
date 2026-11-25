import type { ReactNode } from 'react';
import { useT } from '../i18n';
import { Preferences } from './Preferences';

export function AuthLayout({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  const t = useT();
  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2 font-semibold">
          <img src="/favicon.svg" alt="" className="size-6" />
          {t.appName}
        </div>
        <Preferences />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-[8vh] pb-12">
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
            <h1 className="mb-5 text-xl font-semibold tracking-tight">{title}</h1>
            {children}
          </div>
          {footer && <div className="mt-4 text-center text-sm text-zinc-500 dark:text-zinc-400">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
