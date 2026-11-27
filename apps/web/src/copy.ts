import { useCallback } from 'react';
import { copySecret } from './clipboard';
import { useToast } from './components/ui';
import { useT } from './i18n';

/**
 * Copies and says so in a toast. Secrets go through copySecret (cleared from the clipboard
 * after 30 s). Resolves true only when the clipboard write worked.
 */
export function useCopy() {
  const t = useT();
  const toast = useToast();
  return useCallback(
    async (text: string, opts: { secret?: boolean } = {}): Promise<boolean> => {
      try {
        if (opts.secret) await copySecret(text);
        else await navigator.clipboard.writeText(text);
      } catch {
        toast.show({ id: 'copy', message: t.copyFailed, tone: 'danger' });
        return false;
      }
      toast.show({ id: 'copy', message: opts.secret ? t.copiedSecret : t.copied, tone: 'success' });
      return true;
    },
    [t, toast],
  );
}
