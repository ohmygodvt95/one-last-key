import { useSyncExternalStore } from 'react';

/**
 * Per-device preferences and the recently opened items. Kept in localStorage under new `olk.*`
 * keys: choices and item ids only, never anything decrypted.
 */
export type Prefs = { density: 'comfortable' | 'compact'; sort: 'name' | 'recent' };

const DEFAULTS: Prefs = { density: 'comfortable', sort: 'name' };
const CHOICES: { [K in keyof Prefs]: readonly Prefs[K][] } = { density: ['comfortable', 'compact'], sort: ['name', 'recent'] };
const RECENT_KEY = 'olk.recent';
export const RECENT_MAX = 8;

const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* a preference: nothing to do when storage is unavailable */
  }
  listeners.forEach((f) => f());
}

export function getPref<K extends keyof Prefs>(key: K): Prefs[K] {
  const v = read(`olk.${key}`);
  return (CHOICES[key] as readonly string[]).includes(v ?? '') ? (v as Prefs[K]) : DEFAULTS[key];
}

export const setPref = <K extends keyof Prefs>(key: K, value: Prefs[K]) => write(`olk.${key}`, value);

export function usePref<K extends keyof Prefs>(key: K): Prefs[K] {
  return useSyncExternalStore(subscribe, () => getPref(key));
}

/** Ids of the items opened last, newest first. */
export function recentIds(): string[] {
  try {
    const v: unknown = JSON.parse(read(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function touchRecent(id: string) {
  const next = [id, ...recentIds().filter((x) => x !== id)].slice(0, RECENT_MAX);
  write(RECENT_KEY, JSON.stringify(next));
}
