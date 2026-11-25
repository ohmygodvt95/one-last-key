export const CLEAR_AFTER_MS = 30_000;

let pending: ReturnType<typeof setTimeout> | null = null;

/** Copies a secret and clears it after 30 s if the clipboard still holds it. */
export async function copySecret(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
  if (pending) clearTimeout(pending);
  pending = setTimeout(async () => {
    pending = null;
    try {
      // Reading may be refused (permissions, unfocused page); then leave it.
      if ((await navigator.clipboard.readText()) === text) await navigator.clipboard.writeText('');
    } catch {
      /* best effort */
    }
  }, CLEAR_AFTER_MS);
}
