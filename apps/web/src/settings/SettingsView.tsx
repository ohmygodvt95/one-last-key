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
        <button onClick={onBack} aria-label={t.back} className="rounded-md p-1 text-fg-subtle hover:bg-surface-hover md:hidden">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-xl font-semibold tracking-tight">{t.settings}</h1>
      </div>
      <div className="rounded-xl border border-border bg-surface-raised p-5">
        <SecuritySection />
      </div>
      <div className="rounded-xl border border-border bg-surface-raised p-5">
        <ImportSection store={store} />
      </div>
      <div className="rounded-xl border border-border bg-surface-raised p-5">
        <ExportSection store={store} />
      </div>
      <div className="rounded-xl border border-border bg-surface-raised p-5">
        <AccountSection />
      </div>
    </div>
  );
}
