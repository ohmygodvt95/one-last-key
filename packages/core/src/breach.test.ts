import { describe, expect, it, vi } from 'vitest';
import { ApiClient } from './api';
import { breachPlan, checkBreaches, currentHits, mergeBreach, normalizeBreachRecord, sameHits } from './breach';
import { generateKey } from './crypto';
import { pwnedCount } from './health';
import type { BreachRecord, LoginData, VaultItem } from './items';
import { breachCheckEnabled, getSettings, saveBreachCheckEnabled, saveBreachRecord } from './settings';
import { VaultStore } from './sync';
import { FakeServer } from './testing/fakeServer';

const NOW = new Date('2026-11-28T00:00:00Z');
const login = (id: string, revision: number, password: string, over: Partial<LoginData> = {}, deletedAt: string | null = null): VaultItem => ({
  id, revision, deletedAt,
  data: { kind: 'login', name: id, urls: [], username: 'u', password, notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null, ...over },
});
const record = (over: Partial<BreachRecord> = {}): BreachRecord => ({ at: '2026-11-27T00:00:00Z', revision: 10, hits: {}, ...over });
const ids = (x: { targets: VaultItem[] }) => x.targets.map((i) => i.id);

describe('breachPlan', () => {
  const items = [login('a', 3, 'pw-a'), login('b', 12, 'pw-b'), login('empty', 13, ''), login('arch', 14, 'pw-c', { archived: true }), login('gone', 15, 'pw-d', {}, '2026-01-01'), { id: 'n', revision: 16, deletedAt: null, data: { kind: 'note', name: 'n', notes: '' } } as VaultItem];

  it('first run checks every live, unarchived login that has a password', () => {
    expect(breachPlan(items, undefined, NOW)).toMatchObject({ full: true });
    expect(ids(breachPlan(items, undefined, NOW))).toEqual(['a', 'b']);
  });
  it('within a week only logins changed since the record are due', () => {
    const p = breachPlan(items, record(), NOW);
    expect(p.full).toBe(false);
    expect(ids(p)).toEqual(['b']);
    expect(ids(breachPlan(items, record(), NOW, 12))).toEqual([]); // already covered this session
  });
  it('after a week, or with a record dated in the future, everything is due again', () => {
    expect(breachPlan(items, record({ at: '2026-11-20T23:59:59Z' }), NOW).full).toBe(true);
    expect(breachPlan(items, record({ at: '2027-01-01T00:00:00Z' }), NOW).full).toBe(true);
  });
});

describe('checkBreaches', () => {
  it('asks once per distinct password and maps the answer back to every item', async () => {
    const count = vi.fn(async (pw: string) => (pw === 'shared' ? 7 : 0));
    const progress: [number, number][] = [];
    const targets = [login('a', 1, 'shared'), login('b', 2, 'shared'), login('c', 3, 'unique')] as never;
    const res = await checkBreaches(targets, count, (d, t) => progress.push([d, t]));
    expect(count.mock.calls.map((c) => c[0])).toEqual(['shared', 'unique']);
    expect([...res]).toEqual([['a', 7], ['b', 7], ['c', 0]]);
    expect(progress).toEqual([[0, 2], [1, 2], [2, 2]]);
  });

  it('through pwnedCount, the only thing sent is a 5-character hash prefix: no password, no full hash, no item data', async () => {
    const seen: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seen.push({ url, init });
      return new Response('0000000000000000000000000000000000A:1');
    }) as unknown as typeof fetch;
    const targets = [login('item-id-1', 1, 'S3cret-Passw0rd!', { username: 'an@example.vn', name: 'Bank' })] as never;
    await checkBreaches(targets, (pw) => pwnedCount(pw, fetchImpl));
    expect(seen).toHaveLength(1);
    expect(seen[0]!.url).toMatch(/^https:\/\/api\.pwnedpasswords\.com\/range\/[0-9A-F]{5}$/);
    expect(seen[0]!.init?.body).toBeUndefined();
    expect(JSON.stringify(seen[0])).not.toMatch(/S3cret|an@example|Bank|item-id-1/);
  });

  it('a failed lookup rejects the whole run', async () => {
    await expect(checkBreaches([login('a', 1, 'x')] as never, async () => Promise.reject(new Error('offline')))).rejects.toThrow('offline');
  });
});

describe('mergeBreach / currentHits', () => {
  const items = [login('a', 3, 'pw-a'), login('b', 12, 'pw-b'), login('c', 5, 'pw-c')];

  it('a full run replaces hits and date', () => {
    const plan = breachPlan(items, undefined, NOW);
    expect(mergeBreach(record({ hits: { old: 9 } }), plan, new Map([['a', 0], ['b', 4], ['c', 0]]), items, NOW)).toEqual({ at: NOW.toISOString(), revision: 12, hits: { b: 4 } });
  });
  it('a partial run updates only what it checked, keeps the date, and drops hits of logins that are gone', () => {
    const old = record({ hits: { a: 2, b: 1, deleted: 5 } });
    const plan = breachPlan(items, old, NOW); // b only
    expect(mergeBreach(old, plan, new Map([['b', 0]]), items, NOW)).toEqual({ at: old.at, revision: 12, hits: { a: 2 } });
  });
  it('a hit is not shown for a login edited after the check', () => {
    const rec = record({ hits: { a: 2, b: 1 } });
    expect([...currentHits(items, rec)]).toEqual([['a', 2]]);
    expect([...currentHits(items, rec, 12)]).toEqual([['a', 2], ['b', 1]]);
    expect(currentHits(items, undefined).size).toBe(0);
  });
  it('sameHits', () => {
    expect(sameHits({ a: 1 }, { a: 1 })).toBe(true);
    expect(sameHits({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameHits({ a: 1 }, {})).toBe(false);
  });
});

describe('breach settings in the encrypted settings item', () => {
  const store = () => new VaultStore(new ApiClient('http://api.test', async () => 'tok', new FakeServer().fetch), 'u1', generateKey());

  it('normalizeBreachRecord drops malformed records and entries', () => {
    expect(normalizeBreachRecord(null)).toBeUndefined();
    expect(normalizeBreachRecord({ at: 'yesterday', revision: 1, hits: {} })).toBeUndefined();
    expect(normalizeBreachRecord({ at: '2026-11-27T00:00:00Z', revision: '1', hits: {} })).toBeUndefined();
    expect(normalizeBreachRecord({ at: '2026-11-27T00:00:00Z', revision: 4, hits: { a: 3, b: 'x', c: 0 } })).toEqual({ at: '2026-11-27T00:00:00Z', revision: 4, hits: { a: 3 } });
  });

  it('settings written before the breach check existed read as "on, never checked" and keep their shape', () => {
    const old: VaultItem = { id: 's', revision: 1, deletedAt: null, data: { kind: 'settings', neverSave: ['a.example'], generator: {} as never, autoLockMinutes: 30 } };
    expect(breachCheckEnabled([old])).toBe(true);
    expect(Object.keys(getSettings([old]).data).sort()).toEqual(['autoLockMinutes', 'generator', 'kind', 'neverSave']);
  });

  it('saves the record, keeps other settings, and switching off forgets the results', async () => {
    const s = store();
    await s.save(null, { kind: 'settings', neverSave: ['a.example'], generator: {} as never, autoLockMinutes: 30 });
    await saveBreachRecord(s, record({ hits: { x: 2 } }));
    expect(getSettings(s.items()).data).toMatchObject({ neverSave: ['a.example'], autoLockMinutes: 30, breach: { hits: { x: 2 } } });
    await saveBreachCheckEnabled(s, false);
    expect(breachCheckEnabled(s.items())).toBe(false);
    expect(getSettings(s.items()).data.breach).toBeUndefined();
    await saveBreachRecord(s, record({ hits: { x: 2 } })); // a run that finished after the switch
    expect(getSettings(s.items()).data.breach).toBeUndefined();
    await saveBreachCheckEnabled(s, true);
    expect(breachCheckEnabled(s.items())).toBe(true);
    expect(getSettings(s.items()).data).toMatchObject({ neverSave: ['a.example'], autoLockMinutes: 30 });
  });
});
