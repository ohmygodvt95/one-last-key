import { ApiClient, type LoginData, createVault } from '@my-password/core';
import { FakeServer } from '@my-password/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeChrome } from '../test/fakeChrome';

const FAST = { memoryKiB: 1024, iterations: 1, parallelism: 1 };
let chromeFake: ReturnType<typeof installFakeChrome>;
const login = (name: string, url: string): LoginData => ({ kind: 'login', name, urls: [{ url, match: 'domain' }], username: `${name}-user`, password: `${name}-pw`, notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null });
const tab = (url: string, frameId = 0) => ({ id: 'test', url, frameId, tab: { id: 7 } as chrome.tabs.Tab }) as chrome.runtime.MessageSender;
const framePage = { id: 'test', url: 'chrome-extension://test/frame.html', tab: { id: 7 } as chrome.tabs.Tab } as chrome.runtime.MessageSender;

async function setup() {
  vi.resetModules();
  chromeFake = installFakeChrome();
  const srv = new FakeServer();
  globalThis.fetch = srv.fetch as typeof fetch;
  const api = new ApiClient('http://api.test', async () => 'tok', srv.fetch);
  const { setup } = await createVault((await api.getAccount()).id, 'pw-123456789', FAST);
  await api.setup(setup);
  await chromeFake.storage.local.set({
    serverUrl: 'http://api.test',
    config: { oidcIssuer: 'http://id.test', extensionClientId: 'ext', webUrl: '' },
    tokens: { access: 'tok', refresh: 'r', accessExp: Date.now() + 3_600_000, email: '' },
  });
  const vault = await import('./vault');
  await vault.unlock('pw-123456789');
  const store = await vault.getStore();
  const mine = await store.save(null, login('Mine', 'https://bank.example'));
  const other = await store.save(null, login('Other', 'https://other.example'));
  return { content: await import('./content'), mine, other };
}

describe('content and menu frame messages', () => {
  beforeEach(() => void 0);

  it('lists and fills only logins for the frame URL taken from the sender', async () => {
    const { content, mine, other } = await setup();
    await content.handleContent({ type: 'cs:hello' }, tab('https://login.bank.example/signin'));
    const { token } = (await content.handleContent({ type: 'cs:openMenu', mode: 'fill' }, tab('https://login.bank.example/signin'))) as { token: string };
    const listed = (await content.handleFrame({ type: 'frame:list', frameId: 0, token }, framePage)) as { items: { id: string }[]; host: string };
    expect(listed.host).toBe('login.bank.example');
    expect(listed.items.map((i) => i.id)).toEqual([mine.id]);

    // A tampered menu asking for another site's login is refused.
    await expect(content.handleFrame({ type: 'frame:fill', frameId: 0, token, id: other.id }, framePage)).rejects.toMatchObject({ code: 'not_found' });
    expect(chromeFake.tabs.sent).toHaveLength(0);

    await content.handleFrame({ type: 'frame:fill', frameId: 0, token, id: mine.id }, framePage);
    expect(chromeFake.tabs.sent).toEqual([{ tabId: 7, frameId: 0, msg: { type: 'fill', username: 'Mine-user', password: 'Mine-pw' } }]);
  });

  it('rejects a menu frame without the token the content script was given', async () => {
    const { content } = await setup();
    await content.handleContent({ type: 'cs:openMenu', mode: 'fill' }, tab('https://login.bank.example/'));
    await expect(content.handleFrame({ type: 'frame:list', frameId: 0, token: 'guess' }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
    await expect(content.handleFrame({ type: 'frame:list', frameId: 3, token: 'guess' }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
  });

  it('the web vault itself is excluded', async () => {
    const { content } = await setup();
    await chromeFake.storage.local.set({ config: { oidcIssuer: 'http://id.test', extensionClientId: 'ext', webUrl: 'https://vault.example' } });
    expect(await content.handleContent({ type: 'cs:hello' }, tab('https://vault.example/'))).toEqual({ frameId: 0, disabled: true });
    await expect(content.handleContent({ type: 'cs:capture', username: 'me', password: 'master' }, tab('https://vault.example/'))).rejects.toMatchObject({ code: 'disabled' });
  });

  it('content scripts on non-web URLs are refused', async () => {
    const { content } = await setup();
    await expect(content.handleContent({ type: 'cs:hello' }, tab('chrome-extension://evil/x'))).rejects.toMatchObject({ code: 'bad_sender' });
  });

  it('step-two password is offered once, only on the same site, before it expires', async () => {
    const { content, mine } = await setup();
    chromeFake.tabs.sendMessage = async (tabId, msg, opts) => {
      chromeFake.tabs.sent.push({ tabId, msg, frameId: opts?.frameId });
      return { filledPassword: false }; // username-only form
    };
    const { token } = (await content.handleContent({ type: 'cs:openMenu', mode: 'fill' }, tab('https://login.bank.example/step1'))) as { token: string };
    await content.handleFrame({ type: 'frame:fill', frameId: 0, token, id: mine.id }, framePage);
    expect(await content.handleContent({ type: 'cs:pending' }, tab('https://evil.example/'))).toBeNull();
    expect(await content.handleContent({ type: 'cs:pending' }, tab('https://login.bank.example/step2'))).toEqual({ username: 'Mine-user', password: 'Mine-pw' });
    expect(await content.handleContent({ type: 'cs:pending' }, tab('https://login.bank.example/step2'))).toBeNull();
  });
});
