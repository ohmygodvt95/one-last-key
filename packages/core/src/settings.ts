import { DEFAULT_GENERATOR, type GeneratorOptions } from './generator';
import { type SettingsData, type VaultItem, isSettings } from './items';
import type { VaultStore } from './sync';

const pickFields = <T extends Record<string, unknown>>(defaults: T, v: unknown): T => {
  const out = { ...defaults };
  if (v && typeof v === 'object') {
    for (const k of Object.keys(defaults) as (keyof T)[]) {
      const val = (v as Record<string, unknown>)[k as string];
      if (typeof val === typeof defaults[k]) out[k] = val as T[keyof T];
    }
  }
  return out;
};

/** Merges stored generator options over the defaults, ignoring wrong types. */
export function normalizeGenerator(v: unknown): GeneratorOptions {
  const g = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    mode: g.mode === 'words' || g.mode === 'chars' ? g.mode : DEFAULT_GENERATOR.mode,
    chars: pickFields(DEFAULT_GENERATOR.chars, g.chars),
    words: pickFields(DEFAULT_GENERATOR.words, g.words),
  };
}

/** The user's single settings item (lowest id wins if several exist), with defaults filled in. */
export function getSettings(items: VaultItem[]): { id: string | null; data: SettingsData } {
  const found = items.filter((i) => !i.deletedAt && isSettings(i.data)).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
  const raw = (found?.data ?? {}) as Record<string, unknown>;
  const neverSave = Array.isArray(raw.neverSave) ? raw.neverSave.filter((x): x is string => typeof x === 'string') : [];
  const lock = raw.autoLockMinutes;
  const autoLockMinutes = typeof lock === 'number' && Number.isInteger(lock) && lock >= AUTO_LOCK_MIN && lock <= AUTO_LOCK_MAX ? lock : DEFAULT_AUTO_LOCK_MINUTES;
  return { id: found?.id ?? null, data: { ...raw, kind: 'settings', neverSave, generator: normalizeGenerator(raw.generator), autoLockMinutes } };
}

export const DEFAULT_AUTO_LOCK_MINUTES = 15;
export const AUTO_LOCK_MIN = 1;
export const AUTO_LOCK_MAX = 240;

export async function saveAutoLockMinutes(store: VaultStore, minutes: number): Promise<void> {
  if (!Number.isInteger(minutes) || minutes < AUTO_LOCK_MIN || minutes > AUTO_LOCK_MAX) throw new RangeError('autoLockMinutes out of range');
  const { id, data } = getSettings(store.items());
  await store.save(id, { ...data, autoLockMinutes: minutes });
}

export async function saveGeneratorOptions(store: VaultStore, generator: GeneratorOptions): Promise<void> {
  const { id, data } = getSettings(store.items());
  await store.save(id, { ...data, generator });
}
