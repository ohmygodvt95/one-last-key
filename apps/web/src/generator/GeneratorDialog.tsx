import { type GeneratorOptions, type VaultStore, getSettings, saveGeneratorOptions } from '@my-password/core';
import { useEffect, useRef, useState } from 'react';
import { Dialog } from '../components/ui';
import { useT } from '../i18n';
import { GeneratorPanel } from './GeneratorPanel';

/** Generator in a dialog. Options start from the synced settings item and are
 * saved back when the user copies or uses a password. */
export function GeneratorDialog({ open, onOpenChange, store, onUse }: { open: boolean; onOpenChange: (o: boolean) => void; store: VaultStore; onUse?: (password: string) => void }) {
  const t = useT();
  const [options, setOptions] = useState<GeneratorOptions>(() => getSettings(store.items()).data.generator);
  const saved = useRef(JSON.stringify(options));

  useEffect(() => {
    if (!open) return;
    const g = getSettings(store.items()).data.generator;
    setOptions(g);
    saved.current = JSON.stringify(g);
  }, [open, store]);

  const persist = () => {
    const now = JSON.stringify(options);
    if (now === saved.current) return;
    saved.current = now;
    // A preference: failures (offline, expired session) are not worth interrupting for.
    void saveGeneratorOptions(store, options).catch(() => {
      saved.current = '';
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.generator} closeLabel={t.close}>
      <GeneratorPanel
        value={options}
        onChange={setOptions}
        onCopy={persist}
        onUse={
          onUse &&
          ((pw) => {
            persist();
            onUse(pw);
            onOpenChange(false);
          })
        }
      />
    </Dialog>
  );
}
