import { describe, expect, it } from 'vitest';
import { ApiClient } from './api';
import { encrypt, generateKey } from './crypto';
import { utf8Encode } from './encoding';
import type { LoginData } from './items';
import { VaultStore } from './sync';
import { FakeServer } from './testing/fakeServer';

const login = (name: string, password = 'pw'): LoginData => ({
  kind: 'login', name, urls: [{ url: 'https://example.com', match: 'domain' }], username: 'me', password,
  notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null,
});

function pair() {
  const srv = new FakeServer();
  const key = generateKey();
  const api = new ApiClient('http://api.test', async () => 'tok', srv.fetch);
  return { srv, key, api, a: new VaultStore(api, 'u1', key), b: new VaultStore(api, 'u1', key) };
}

describe('VaultStore', () => {
  it('save then sync on second store sees item', async () => {
    const { a, b } = pair();
    const saved = await a.save(null, login('GitHub', 'p@ss🔐'));
    expect(saved.revision).toBe(1);
    await b.sync();
    expect(b.items()).toHaveLength(1);
    expect(b.items()[0]!.data).toEqual(login('GitHub', 'p@ss🔐'));
    expect(b.revision).toBe(1);
  });

  it('snapshot restore roundtrip without network', async () => {
    const { a, key, api } = pair();
    await a.save(null, login('Offline'));
    await a.sync();
    const snap = JSON.parse(JSON.stringify(a.snapshot()));
    const offline = new VaultStore(new ApiClient('http://api.test', async () => 'tok', async () => {
      throw new TypeError('offline');
    }), 'u1', key);
    await offline.loadSnapshot(snap);
    expect(offline.items().map((i) => (i.data as LoginData).name)).toEqual(['Offline']);
    expect(offline.revision).toBe(1);
    expect(api).toBeDefined();
  });

  it('restore then sync continues from revision', async () => {
    const { a, b, srv } = pair();
    await a.save(null, login('one'));
    await b.sync();
    const snap = b.snapshot();
    await a.save(null, login('two'));
    const calls = srv.calls;
    const c = new VaultStore(new ApiClient('http://api.test', async () => 'tok', srv.fetch), 'u1', (b as unknown as { vaultKey: Uint8Array }).vaultKey);
    await c.loadSnapshot(snap);
    await c.sync();
    expect(c.items().map((i) => (i.data as LoginData).name).sort()).toEqual(['one', 'two']);
    expect(srv.calls).toBe(calls + 1);
  });

  it('notifies subscribers on change', async () => {
    const { a } = pair();
    let n = 0;
    const off = a.subscribe(() => n++);
    await a.save(null, login('x'));
    off();
    await a.save(null, login('y'));
    expect(n).toBe(1);
  });

  it('incremental sync applies tombstone and restore', async () => {
    const { a, b } = pair();
    const it1 = await a.save(null, login('one'));
    await b.sync();
    await a.remove(it1.id);
    await b.sync();
    expect(b.items()[0]!.deletedAt).not.toBeNull();
    await a.restore(it1.id);
    await b.sync();
    expect(b.items()[0]!.deletedAt).toBeNull();
    await a.remove(it1.id);
    await a.purge(it1.id);
    await b.sync();
    expect(b.items()).toHaveLength(0);
    expect(a.items()).toHaveLength(0);
  });

  it('own write does not skip changes made elsewhere in between', async () => {
    const { a, b } = pair();
    await a.save(null, login('first'));
    await b.sync();
    await a.save(null, login('from-a')); // revision 2, b has not seen it
    await b.save(null, login('from-b')); // revision 3
    await b.sync();
    expect(b.items().map((i) => (i.data as LoginData).name).sort()).toEqual(['first', 'from-a', 'from-b']);
  });

  it('save with the revision captured at edit start detects changes synced meanwhile', async () => {
    const { a, b } = pair();
    const x = await a.save(null, login('Mail', 'v1'));
    await b.sync();
    const baseAtEditStart = b.get(x.id)!.revision;
    await a.save(x.id, login('Mail', 'from-a'));
    await b.sync(); // periodic sync while B's form is open
    const result = await b.save(x.id, login('Mail', 'from-b'), baseAtEditStart);
    expect(result.id).not.toBe(x.id);
    expect((b.get(x.id)!.data as LoginData).password).toBe('from-a');
    expect((result.data as LoginData).password).toBe('from-b');
  });

  it('conflict creates copy', async () => {
    const { a, b } = pair();
    const x = await a.save(null, login('Mail', 'v1'));
    await b.sync();
    await a.save(x.id, login('Mail', 'from-a'));
    const copy = await b.save(x.id, login('Mail', 'from-b'));
    expect(copy.id).not.toBe(x.id);
    expect((copy.data as LoginData).name).toBe('Mail (bản xung đột)');
    expect((copy.data as LoginData).password).toBe('from-b');
    const original = b.items().find((i) => i.id === x.id)!;
    expect((original.data as LoginData).password).toBe('from-a');
    await a.sync();
    expect(a.items()).toHaveLength(2);
  });

  it('corrupt item is reported not fatal', async () => {
    const { srv, key, api, a } = pair();
    await a.save(null, login('good'));
    const badId = '99999999-9999-4999-8999-999999999999';
    // Encrypted for a different item id → AAD mismatch.
    await api.putItem(badId, await encrypt(key, utf8Encode('{}'), 'item:u1:other'), 0);
    const c = new VaultStore(api, 'u1', key);
    await c.sync();
    expect(c.items().map((i) => (i.data as LoginData).name)).toEqual(['good']);
    expect(c.errors).toEqual([{ id: badId, error: 'decrypt_failed' }]);
    expect(srv.calls).toBeGreaterThan(0);
  });

  it('unknown kind preserved', async () => {
    const { a, b } = pair();
    const future = { kind: 'future', name: 'x', extra: { nested: [1, 2] } };
    const it1 = await a.save(null, future as never);
    await b.sync();
    expect(b.items()[0]!.data).toEqual(future);
    await b.save(it1.id, b.items()[0]!.data);
    await a.sync();
    expect(a.items()[0]!.data).toEqual(future);
  });
});
