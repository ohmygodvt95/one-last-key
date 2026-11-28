import { describe, expect, it } from 'vitest';
import { ApiClient } from './api';
import { generateKey } from './crypto';
import { DEFAULT_GENERATOR } from './generator';
import type { VaultItem } from './items';
import { getSettings, saveAutoLockMinutes, saveBreachCheckEnabled, saveGeneratorOptions, saveTourSeen, tourSeen } from './settings';
import { VaultStore } from './sync';
import { FakeServer } from './testing/fakeServer';

const newStore = () => new VaultStore(new ApiClient('http://api.test', async () => 'tok', new FakeServer().fetch), 'u1', generateKey());

describe('settings', () => {
  it('defaults when absent', () => {
    expect(getSettings([])).toEqual({ id: null, data: { kind: 'settings', neverSave: [], generator: DEFAULT_GENERATOR, autoLockMinutes: 15 } });
  });

  it('save then read back', async () => {
    const store = newStore();
    const opts = { ...DEFAULT_GENERATOR, mode: 'words' as const, words: { ...DEFAULT_GENERATOR.words, words: 6 } };
    await saveGeneratorOptions(store, opts);
    await saveGeneratorOptions(store, { ...opts, words: { ...opts.words, separator: '.' } });
    const s = getSettings(store.items());
    expect(s.id).not.toBeNull();
    expect(s.data.generator.words).toMatchObject({ words: 6, separator: '.' });
    expect(store.items().filter((i) => i.data.kind === 'settings')).toHaveLength(1);
  });

  it('fills missing fields', () => {
    const items: VaultItem[] = [{ id: 'a', revision: 1, deletedAt: null, data: { kind: 'settings', generator: { mode: 'words', chars: { length: 30 } } } }];
    const s = getSettings(items).data;
    expect(s.neverSave).toEqual([]);
    expect(s.generator.mode).toBe('words');
    expect(s.generator.chars).toEqual({ ...DEFAULT_GENERATOR.chars, length: 30 });
    expect(s.generator.words).toEqual(DEFAULT_GENERATOR.words);
  });

  it('ignores invalid stored values', () => {
    const items: VaultItem[] = [{ id: 'a', revision: 1, deletedAt: null, data: { kind: 'settings', generator: { mode: 'bogus', chars: { length: 'x', upper: 'yes' } }, neverSave: 'nope' } }];
    const s = getSettings(items).data;
    expect(s.generator).toEqual(DEFAULT_GENERATOR);
    expect(s.neverSave).toEqual([]);
  });

  it('concurrent saves from two devices keep a single settings item (last write wins)', async () => {
    const srv = new FakeServer();
    const key = generateKey();
    const api = new ApiClient('http://api.test', async () => 'tok', srv.fetch);
    const a = new VaultStore(api, 'u1', key);
    const b = new VaultStore(api, 'u1', key);
    await saveGeneratorOptions(a, DEFAULT_GENERATOR);
    await b.sync();
    await saveGeneratorOptions(a, { ...DEFAULT_GENERATOR, mode: 'words' });
    await saveGeneratorOptions(b, { ...DEFAULT_GENERATOR, chars: { ...DEFAULT_GENERATOR.chars, length: 40 } });
    await a.sync();
    const settings = a.items().filter((i) => i.data.kind === 'settings');
    expect(settings).toHaveLength(1);
    expect(getSettings(a.items()).data.generator.chars.length).toBe(40);
  });

  it('auto-lock minutes: saved, bounded, defaulted', async () => {
    const store = newStore();
    await saveAutoLockMinutes(store, 60);
    expect(getSettings(store.items()).data.autoLockMinutes).toBe(60);
    await expect(saveAutoLockMinutes(store, 0)).rejects.toThrow();
    await expect(saveAutoLockMinutes(store, 241)).rejects.toThrow();
    const bad: VaultItem[] = [{ id: 'a', revision: 1, deletedAt: null, data: { kind: 'settings', autoLockMinutes: 'soon' } }];
    expect(getSettings(bad).data.autoLockMinutes).toBe(15);
    // Saving one setting keeps the others.
    await saveGeneratorOptions(store, { ...DEFAULT_GENERATOR, mode: 'words' });
    expect(getSettings(store.items()).data).toMatchObject({ autoLockMinutes: 60, generator: { mode: 'words' } });
  });

  it('concurrent changes to different settings are both kept', async () => {
    const srv = new FakeServer();
    const key = generateKey();
    const api = new ApiClient('http://api.test', async () => 'tok', srv.fetch);
    const a = new VaultStore(api, 'u1', key);
    const b = new VaultStore(api, 'u1', key);
    await saveGeneratorOptions(a, DEFAULT_GENERATOR);
    await b.sync();
    const { id, data } = getSettings(a.items());
    await a.save(id, { ...data, neverSave: ['example.com'] }); // device A: never-save list
    await saveGeneratorOptions(b, { ...DEFAULT_GENERATOR, mode: 'words' }); // device B, stale copy: generator
    await a.sync();
    expect(getSettings(a.items()).data).toMatchObject({ neverSave: ['example.com'], generator: { mode: 'words' } });
  });

  it('tour seen: absent until saved, then kept by every other settings save', async () => {
    const store = newStore();
    expect(tourSeen(store.items())).toBe(false);
    expect('tourSeen' in getSettings(store.items()).data).toBe(false); // no key while unset
    await saveGeneratorOptions(store, DEFAULT_GENERATOR);
    expect(tourSeen(store.items())).toBe(false);
    await saveTourSeen(store);
    expect(tourSeen(store.items())).toBe(true);
    const revision = store.items()[0]!.revision;
    await saveTourSeen(store); // already seen: nothing is written
    expect(store.items()[0]!.revision).toBe(revision);
    await saveAutoLockMinutes(store, 30);
    await saveBreachCheckEnabled(store, false);
    await saveBreachCheckEnabled(store, true);
    await saveGeneratorOptions(store, { ...DEFAULT_GENERATOR, mode: 'words' });
    expect(getSettings(store.items()).data).toMatchObject({ tourSeen: true, autoLockMinutes: 30, generator: { mode: 'words' } });
    expect(store.items().filter((i) => i.data.kind === 'settings')).toHaveLength(1);
  });

  it('tour seen: only a real true counts', () => {
    const mk = (v: unknown): VaultItem[] => [{ id: 'a', revision: 1, deletedAt: null, data: { kind: 'settings', tourSeen: v } }];
    for (const v of ['yes', 1, {}, null, false]) {
      expect(tourSeen(mk(v))).toBe(false);
      expect('tourSeen' in getSettings(mk(v)).data).toBe(false);
    }
    expect(tourSeen(mk(true))).toBe(true);
    expect(tourSeen([{ id: 'a', revision: 1, deletedAt: '2026-01-01T00:00:00Z', data: { kind: 'settings', tourSeen: true } }])).toBe(false);
  });

  it('tour seen survives a client that does not know the key', async () => {
    // What a client from before the tour does: read the raw record, change one setting it knows, write everything back.
    const srv = new FakeServer();
    const key = generateKey();
    const api = new ApiClient('http://api.test', async () => 'tok', srv.fetch);
    const now = new VaultStore(api, 'u1', key);
    await saveTourSeen(now);
    const old = new VaultStore(api, 'u1', key);
    await old.sync();
    const item = old.items().find((i) => i.data.kind === 'settings')!;
    const { ...carried } = item.data as Record<string, unknown>;
    await old.save(item.id, { ...carried, kind: 'settings', autoLockMinutes: 45 });
    await now.sync();
    expect(getSettings(now.items()).data).toMatchObject({ tourSeen: true, autoLockMinutes: 45 });
  });

  it('tour seen and another device\'s change to a different setting are both kept', async () => {
    const srv = new FakeServer();
    const key = generateKey();
    const api = new ApiClient('http://api.test', async () => 'tok', srv.fetch);
    const a = new VaultStore(api, 'u1', key);
    const b = new VaultStore(api, 'u1', key);
    await saveGeneratorOptions(a, DEFAULT_GENERATOR);
    await b.sync();
    await saveAutoLockMinutes(a, 60);
    await saveTourSeen(b); // stale copy
    await a.sync();
    expect(getSettings(a.items()).data).toMatchObject({ tourSeen: true, autoLockMinutes: 60 });
  });

  it('picks lowest id when two exist', () => {
    const mk = (id: string, words: number): VaultItem => ({ id, revision: 1, deletedAt: null, data: { kind: 'settings', neverSave: [], generator: { ...DEFAULT_GENERATOR, words: { ...DEFAULT_GENERATOR.words, words } } } });
    expect(getSettings([mk('b', 7), mk('a', 4)])).toMatchObject({ id: 'a', data: { generator: { words: { words: 4 } } } });
  });
});
