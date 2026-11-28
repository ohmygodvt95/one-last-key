import { DEFAULT_GENERATOR, type GeneratorOptions } from './generator';
import { normalizeBreachRecord } from './breach';
import { type BreachRecord, type SettingsData, type VaultItem, isSettings } from './items';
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
  // The optional keys stay absent when unset, so a settings item no newer client touched keeps its shape.
  const { breach: rawBreach, breachCheck: rawCheck, tourSeen: rawSeen, ...rest } = raw;
  const breach = normalizeBreachRecord(rawBreach);
  return {
    id: found?.id ?? null,
    data: {
      ...rest,
      kind: 'settings',
      neverSave,
      generator: normalizeGenerator(raw.generator),
      autoLockMinutes,
      ...(rawCheck === false ? { breachCheck: false } : {}),
      ...(breach ? { breach } : {}),
      ...(rawSeen === true ? { tourSeen: true as const } : {}),
    },
  };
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

/** The automatic breach check is on unless it was switched off. */
export const breachCheckEnabled = (items: VaultItem[]): boolean => getSettings(items).data.breachCheck !== false;

/** Turning the check off also forgets its results. */
export async function saveBreachCheckEnabled(store: VaultStore, enabled: boolean): Promise<void> {
  const { id, data } = getSettings(store.items());
  const { breach: _breach, breachCheck: _flag, ...rest } = data;
  await store.save(id, enabled ? { ...rest, ...(data.breach ? { breach: data.breach } : {}) } : { ...rest, breachCheck: false });
}

export async function saveBreachRecord(store: VaultStore, breach: BreachRecord): Promise<void> {
  const { id, data } = getSettings(store.items());
  if (data.breachCheck === false) return; // switched off while a run was in flight
  await store.save(id, { ...data, breach });
}

/** Whether the person has finished or skipped the guided tour (on any device). */
export const tourSeen = (items: VaultItem[]): boolean => getSettings(items).data.tourSeen === true;

/**
 * Remembers that the guided tour was finished or skipped. It lives in the encrypted settings
 * item, so it follows the account; a client that does not know the key carries it through.
 */
export async function saveTourSeen(store: VaultStore): Promise<void> {
  const { id, data } = getSettings(store.items());
  if (data.tourSeen === true) return;
  await store.save(id, { ...data, tourSeen: true });
}
