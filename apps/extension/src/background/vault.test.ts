import { ApiClient, DEFAULT_GENERATOR, type LoginData, createVault } from '@my-password/core';
import { FakeServer } from '@my-password/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeChrome } from '../test/fakeChrome';

const FAST = { memoryKiB: 1024, iterations: 1, parallelism: 1 };
const PASSWORD = 'correct horse 1';
let chromeFake: ReturnType<typeof installFakeChrome>;
let srv: FakeServer;

const login = (name: string): LoginData => ({ kind: 'login', name, urls: [{ url: 'https://example.com', match: 'domain' }], username: 'me', password: 'pw', notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null });
const freshModule = async () => {
  vi.resetModules(); // a new service worker instance: module state is gone
  return import('./vault');
};

beforeEach(async () => {
  chromeFake = installFakeChrome();
  srv = new FakeServer();
  globalThis.fetch = srv.fetch as typeof fetch;
  const api = new ApiClient('http://api.test', async () => 'tok', srv.fetch);
  const acct = await api.getAccount();
  const { setup } = await createVault(acct.id, PASSWORD, FAST);
  await api.setup(setup);
  await chromeFake.storage.local.set({
    serverUrl: 'http://api.test',
    config: { oidcIssuer: 'http://id.test', extensionClientId: 'ext', webUrl: '' },
    tokens: { access: 'tok', refresh: 'r', accessExp: Date.now() + 3_600_000, email: 'tok@x.com' },
  });
});

describe('background vault', () => {
  it('lists categories and the logins used last, newest first', async () => {
    const v = await freshModule();
    await v.unlock(PASSWORD);
    const store = await v.getStore();
    const cat = await store.save(null, { kind: 'category', name: 'Work' });
    const a = await store.save(null, { ...login('A'), categoryId: cat.id });
    const b = await store.save(null, login('B'));
    await v.reveal(a.id);
    await v.reveal(b.id);
    await v.reveal(a.id);
    const res = await v.list(null);
    expect(res.categories).toEqual([{ id: cat.id, name: 'Work' }]);
    expect(res.all.find((i) => i.id === a.id)?.categoryId).toBe(cat.id);
    expect(res.recent).toEqual([a.id, b.id]);
    await store.remove(a.id);
    expect((await v.list(null)).recent).toEqual([b.id]);
  });

  it('gives the popup the vault generator settings, and the defaults while locked', async () => {
    const v = await freshModule();
    expect(await v.generatorOptions()).toEqual(DEFAULT_GENERATOR);
    await v.unlock(PASSWORD);
    const generator = { ...DEFAULT_GENERATOR, mode: 'words' as const };
    await (await v.getStore()).save(null, { kind: 'settings', neverSave: [], generator, autoLockMinutes: 15 });
    expect(await v.generatorOptions()).toEqual(generator);
  });

  it('rebuilds the store from storage after a service worker restart', async () => {
    const v1 = await freshModule();
    await v1.unlock(PASSWORD);
    await (await v1.getStore()).save(null, login('Kept'));
    globalThis.fetch = (async () => {
      throw new TypeError('offline');
    }) as typeof fetch;
    const v2 = await freshModule();
    expect((await v2.getState()).status).toBe('unlocked');
    expect((await v2.list(null)).all.map((i) => i.name)).toEqual(['Kept']);
  });

  it('unlocks offline from the cached account and snapshot', async () => {
    const v1 = await freshModule();
    await v1.unlock(PASSWORD);
    await (await v1.getStore()).save(null, login('Cached'));
    await v1.lock();
    globalThis.fetch = (async () => {
      throw new TypeError('offline');
    }) as typeof fetch;
    const v2 = await freshModule();
    const state = await v2.getState();
    expect(state).toMatchObject({ status: 'locked', offline: true });
    expect(await v2.unlock(PASSWORD)).toEqual({ offline: true });
    expect((await v2.list(null)).all.map((i) => i.name)).toEqual(['Cached']);
    await expect((await v2.getStore()).save(null, login('New'))).rejects.toMatchObject({ code: 'network' });
  });

  it('fillTab checks the tab\'s current URL, not the cached one', async () => {
    const v = await freshModule();
    await v.unlock(PASSWORD);
    const it = await (await v.getStore()).save(null, login('Ex'));
    (chromeFake.tabs as unknown as { get: (id: number) => Promise<{ url: string }> }).get = async () => ({ url: 'https://evil.test/login' });
    await expect(v.fillTab(it.id, { id: 7, url: 'https://example.com/login' })).rejects.toMatchObject({ code: 'not_for_this_page' });
    expect(chromeFake.tabs.sent).toEqual([]);
    (chromeFake.tabs as unknown as { get: (id: number) => Promise<{ url: string }> }).get = async () => ({ url: 'https://example.com/login' });
    await v.fillTab(it.id, { id: 7, url: 'https://example.com/login' });
    expect(chromeFake.tabs.sent).toHaveLength(1);
  });

  it('wrong password is reported and leaves the vault locked', async () => {
    const v = await freshModule();
    await expect(v.unlock('nope')).rejects.toMatchObject({ code: 'wrong_password' });
    expect((await v.getState()).status).toBe('locked');
  });

  it('auto-locks after the idle timeout', async () => {
    const v = await freshModule();
    await v.unlock(PASSWORD);
    const now = Date.now();
    await v.checkAutoLock(now + 14 * 60_000);
    expect((await v.getState()).status).toBe('unlocked');
    await v.checkAutoLock(now + 16 * 60_000);
    expect((await v.getState()).status).toBe('locked');
    expect(chromeFake.storage.session.data.vaultKey).toBeUndefined();
  });

  it('expired identity session signs out', async () => {
    srv.expired.add('tok');
    await chromeFake.storage.local.set({ tokens: { access: 'tok', refresh: 'r', accessExp: 0, email: '' } });
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/token')) return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
      return srv.fetch(input, init);
    }) as typeof fetch;
    const v = await freshModule();
    expect((await v.getState()).status).toBe('signedOut');
    expect(chromeFake.storage.local.data.tokens).toBeUndefined();
  });
});

describe('periodic sync', () => {
  it('syncIfDue pulls changes made elsewhere at most every 5 minutes', async () => {
    const v = await freshModule();
    await v.unlock(PASSWORD);
    const other = new (await import('@my-password/core')).VaultStore(new ApiClient('http://api.test', async () => 'tok', srv.fetch), ((await chromeFake.storage.local.get("account")).account as { id: string }).id, (await import('@my-password/core')).b64urlDecode((await chromeFake.storage.session.get('vaultKey')).vaultKey as string));
    await other.save(null, login('From web'));
    const now = Date.now();
    expect(await v.syncIfDue(now + 60_000)).toBe(false); // synced at unlock less than 5 min ago
    expect((await v.list(null)).all).toHaveLength(0);
    expect(await v.syncIfDue(now + 6 * 60_000)).toBe(true);
    expect((await v.list(null)).all.map((i) => i.name)).toEqual(['From web']);
  });

  it('periodic sync does not count as user activity', async () => {
    const v = await freshModule();
    await v.unlock(PASSWORD);
    const before = (await chromeFake.storage.session.get('lastActivity')).lastActivity;
    await v.syncIfDue(Date.now() + 6 * 60_000);
    expect((await chromeFake.storage.session.get('lastActivity')).lastActivity).toBe(before);
  });
});

describe('token refresh', () => {
  it('a rate-limited refresh keeps the session (it is not an expired login)', async () => {
    await chromeFake.storage.local.set({ tokens: { access: 'tok', refresh: 'r', accessExp: 0, email: '' } });
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/token')) return new Response('{"error":"slow_down"}', { status: 429 });
      return srv.fetch(input, init);
    }) as typeof fetch;
    const v = await freshModule();
    const state = await v.getState();
    expect(state.status).not.toBe('signedOut');
    expect(chromeFake.storage.local.data.tokens).toBeDefined();
  });
});

describe('extension redesign', () => {
  it('lists the logins that can be filled on this page before those that need the http confirmation', async () => {
    const v = await freshModule();
    await v.unlock(PASSWORD);
    const store = await v.getStore();
    const https = await store.save(null, { ...login('Aaa secure'), urls: [{ url: 'https://example.com', match: 'domain' }] });
    const http = await store.save(null, { ...login('Zzz plain'), urls: [{ url: 'http://example.com', match: 'domain' }] });
    const res = await v.list('http://example.com/login');
    expect(res.current.map((i) => [i.id, i.insecure])).toEqual([[http.id, false], [https.id, true]]);
  });

  it('stores generator settings from the popup in the vault settings item, repaired if out of range', async () => {
    const v = await freshModule();
    await v.unlock(PASSWORD);
    const saved = await v.setGeneratorOptions({ mode: 'chars', chars: { ...DEFAULT_GENERATOR.chars, length: 5000 }, words: DEFAULT_GENERATOR.words, extra: 'ignored' });
    expect(saved.chars.length).toBe(128);
    expect(await v.generatorOptions()).toEqual(saved);
    // Other settings of the item are untouched.
    const { getSettings } = await import('@my-password/core');
    expect(getSettings((await v.getStore()).items()).data).toMatchObject({ neverSave: [], autoLockMinutes: 15, generator: saved });
    // The in-page generator and "generate" in the popup now follow it.
    expect(await v.generatePassword()).toHaveLength(128);
  });

  it('refuses to store generator settings while locked', async () => {
    const v = await freshModule();
    await expect(v.setGeneratorOptions(DEFAULT_GENERATOR)).rejects.toMatchObject({ code: 'locked' });
  });

  it('fills a generated password only into a live web page and reports when there is no field for it', async () => {
    const v = await freshModule();
    await v.unlock(PASSWORD);
    chromeFake.tabs.list = [{ id: 5, url: 'https://shop.example/signup' }, { id: 6, url: 'chrome://settings' }];
    await expect(v.fillGenerated('S3cret!', undefined)).rejects.toMatchObject({ code: 'no_page' });
    await expect(v.fillGenerated('S3cret!', { id: 6, url: 'https://old.example' })).rejects.toMatchObject({ code: 'no_page' });
    await expect(v.fillGenerated('', { id: 5, url: 'https://shop.example/signup' })).rejects.toMatchObject({ code: 'no_page' });
    expect(chromeFake.tabs.sent).toHaveLength(0);

    chromeFake.tabs.sendMessage = async (tabId, msg, opts) => {
      chromeFake.tabs.sent.push({ tabId, msg, frameId: opts?.frameId });
      return { filled: false };
    };
    await expect(v.fillGenerated('S3cret!', { id: 5, url: 'https://shop.example/signup' })).rejects.toMatchObject({ code: 'no_password_field' });
    chromeFake.tabs.sendMessage = async (tabId, msg, opts) => {
      chromeFake.tabs.sent.push({ tabId, msg, frameId: opts?.frameId });
      return { filled: true };
    };
    await v.fillGenerated('S3cret!', { id: 5, url: 'https://shop.example/signup' });
    expect(chromeFake.tabs.sent.at(-1)).toEqual({ tabId: 5, frameId: 0, msg: { type: 'fillGenerated', password: 'S3cret!', anyForm: true } });
  });
});
