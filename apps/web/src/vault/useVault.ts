import { ApiError, type VaultItem, type VaultStore } from '@my-password/core';
import { useEffect, useMemo, useState } from 'react';

export const SYNC_INTERVAL_MS = 5 * 60_000;

/** Re-renders on store changes and syncs periodically while mounted. */
export function useVault(store: VaultStore, onExpired: () => void) {
  const [version, setVersion] = useState(0);
  const [syncing, setSyncing] = useState(false);
  /** The last sync failure (cleared by the next success); `at` makes repeats distinguishable. */
  const [syncError, setSyncError] = useState<{ error: unknown; at: number } | null>(null);

  useEffect(() => store.subscribe(() => setVersion((v) => v + 1)), [store]);

  const sync = useMemo(
    () =>
      /** Resolves true when the vault is up to date. */
      async (): Promise<boolean> => {
        setSyncing(true);
        try {
          await store.sync();
          setSyncError(null);
          return true;
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) onExpired();
          else setSyncError({ error: e, at: Date.now() });
          return false;
        } finally {
          setSyncing(false);
        }
      },
    [store, onExpired],
  );

  useEffect(() => {
    const id = setInterval(sync, SYNC_INTERVAL_MS);
    return () => clearInterval(id);
  }, [sync]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items: VaultItem[] = useMemo(() => store.items(), [store, version]);
  return { items, errors: store.errors, sync, syncing, syncError };
}
