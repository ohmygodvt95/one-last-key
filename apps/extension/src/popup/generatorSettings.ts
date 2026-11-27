import { DEFAULT_GENERATOR, type GeneratorOptions, clampGeneratorOptions, normalizeGenerator } from '@my-password/core';

/**
 * Generator settings have one home: the settings item of the vault, shared with the web vault and
 * the in-page generator. Earlier versions of the popup kept their own copy under this
 * `localStorage` key. It now only holds a choice that has not reached the vault yet: the old copy
 * on first run after the update, or a change made while offline. It is written to the vault at the
 * next chance and removed once that worked, so nobody loses the options they had.
 */
export const PENDING_KEY = 'mp.generator';

export type GeneratorDeps = {
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  /** The options in the vault's settings item. */
  fetchVault: () => Promise<GeneratorOptions>;
  /** Writes the options to the vault's settings item; rejects when that is not possible now. */
  saveVault: (o: GeneratorOptions) => Promise<void>;
};

const tidy = (v: unknown) => clampGeneratorOptions(normalizeGenerator(v));

export function readPending(storage: GeneratorDeps['storage']): GeneratorOptions | null {
  try {
    const raw = storage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? tidy(parsed) : null;
  } catch {
    return null;
  }
}

function forget(storage: GeneratorDeps['storage'], written: GeneratorOptions) {
  try {
    // Unless a newer choice was parked meanwhile.
    if (storage.getItem(PENDING_KEY) === JSON.stringify(written)) storage.removeItem(PENDING_KEY);
  } catch {
    // Storage unavailable: nothing was parked either.
  }
}

/** The options to start with. A parked choice wins and is moved into the vault. */
export async function loadGeneratorOptions(d: GeneratorDeps): Promise<GeneratorOptions> {
  const pending = readPending(d.storage);
  if (pending) {
    try {
      d.storage.setItem(PENDING_KEY, JSON.stringify(pending)); // normalised, so `forget` can compare
      await d.saveVault(pending);
      forget(d.storage, pending);
    } catch {
      // Offline or locked: it stays parked and still applies here.
    }
    return pending;
  }
  try {
    return tidy(await d.fetchVault());
  } catch {
    return DEFAULT_GENERATOR;
  }
}

/** Parks a changed choice at once, so closing the popup right after cannot lose it. */
export function parkGeneratorOptions(d: Pick<GeneratorDeps, 'storage'>, options: GeneratorOptions): void {
  try {
    d.storage.setItem(PENDING_KEY, JSON.stringify(tidy(options)));
  } catch {
    // Not remembered; the options still apply while the popup is open.
  }
}

/** Writes a choice to the vault; on success nothing stays in `localStorage`. Returns whether it was saved. */
export async function saveGeneratorChoice(d: GeneratorDeps, options: GeneratorOptions): Promise<boolean> {
  const o = tidy(options);
  parkGeneratorOptions(d, o);
  try {
    await d.saveVault(o);
  } catch {
    return false;
  }
  forget(d.storage, o);
  return true;
}
