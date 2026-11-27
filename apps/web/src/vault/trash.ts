import type { VaultStore } from '@my-password/core';
import type { ToastApi } from '../components/ui';
import type { Dict } from '../i18n';

export const UNDO_MS = 8000;

/**
 * Moves an item to the trash and offers to take it back: "Moved to trash · Undo".
 * Resolves true once the item is in the trash. Failures go to `onError` (which also
 * handles an expired session), never to the caller.
 */
export async function trashWithUndo(o: {
  store: Pick<VaultStore, 'remove' | 'restore'>;
  id: string;
  toast: ToastApi;
  t: Dict;
  onError: (e: unknown) => void;
  /** Called after Undo put the item back. */
  onRestored?: (id: string) => void;
}): Promise<boolean> {
  try {
    await o.store.remove(o.id);
  } catch (e) {
    o.onError(e);
    return false;
  }
  o.toast.show({
    id: 'trash',
    message: o.t.movedToTrash,
    duration: UNDO_MS,
    action: {
      label: o.t.undo,
      onClick: () => {
        o.store.restore(o.id).then(
          () => o.onRestored?.(o.id),
          (e) => o.onError(e),
        );
      },
    },
  });
  return true;
}
