import type { VaultStore } from '@my-password/core';
import { ArrowLeft } from 'lucide-react';
import { useT } from '../i18n';
import { AccountSection } from './AccountSection';
import { ExportSection } from './ExportSection';
import { ImportSection } from './ImportSection';
import { SecuritySection } from './SecuritySection';

export function SettingsView({ store, onBack }: { store: VaultStore; onBack: () => void }) {
  const t = useT();
  return (
    <div className="mx-auto max-w-2xl space-y-8 p-5 sm:p-8">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label={t.back} className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 md:hidden dark:hover:bg-zinc-800">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-xl font-semibold tracking-tight">{t.settings}</h1>
      </div>
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <SecuritySection />
      </div>
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <ImportSection store={store} />
      </div>
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <ExportSection store={store} />
      </div>
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <AccountSection />
      </div>
    </div>
  );
}
