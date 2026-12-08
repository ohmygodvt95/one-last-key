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

  it('offers a new password on any password field, filling only that field', async () => {
    const { content } = await setup();
    const open = async (mode: 'fill' | 'signup' | 'otp', passwordField?: boolean) => (await content.handleContent({ type: 'cs:openMenu', mode, passwordField }, tab('https://bank.example/login'))) as { token: string };

    // A username field of a login form: logins only, no password to generate or copy.
    let { token } = await open('fill', false);
    expect(await content.handleFrame({ type: 'frame:list', frameId: 0, token }, framePage)).toMatchObject({ canGenerate: false });
    await expect(content.handleFrame({ type: 'frame:useGenerated', frameId: 0, token, password: 'x' }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
    await expect(content.handleFrame({ type: 'frame:copied', frameId: 0, token }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
    // A forged flag cannot turn a one-time-code menu into a generator.
    ({ token } = await open('otp', true));
    await expect(content.handleFrame({ type: 'frame:useGenerated', frameId: 0, token, password: 'x' }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });

    // The password field of a login form: its logins, and a generator that fills that field alone.
    ({ token } = await open('fill', true));
    expect(await content.handleFrame({ type: 'frame:list', frameId: 0, token }, framePage)).toMatchObject({ canGenerate: true, items: [{ name: 'Mine' }] });
    const { password } = (await content.handleFrame({ type: 'frame:generate', frameId: 0, token }, framePage)) as { password: string };
    await content.handleFrame({ type: 'frame:copied', frameId: 0, token }, framePage);
    expect(chromeFake.alarms.all['clipboard-clear']).toBeDefined();
    await content.handleFrame({ type: 'frame:useGenerated', frameId: 0, token, password }, framePage);
    expect(chromeFake.tabs.sent.at(-1)).toEqual({ tabId: 7, frameId: 0, msg: { type: 'fill', target: 'field', password } });

    // A sign-up form still fills every new-password field.
    ({ token } = await open('signup'));
    expect(await content.handleFrame({ type: 'frame:list', frameId: 0, token }, framePage)).toMatchObject({ canGenerate: true });
    await content.handleFrame({ type: 'frame:useGenerated', frameId: 0, token, password }, framePage);
    expect(chromeFake.tabs.sent.at(-1)).toMatchObject({ msg: { type: 'fill', target: 'signup', password } });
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

describe('review fixes', () => {
  async function capture(content: Awaited<ReturnType<typeof setup>>['content'], url: string, username: string, password: string) {
    return (await content.handleContent({ type: 'cs:capture', username, password }, tab(url))) as { token: string | null };
  }

  it('I3: after sign-out an open menu can no longer fill', async () => {
    const { content, mine } = await setup();
    const { token } = (await content.handleContent({ type: 'cs:openMenu', mode: 'fill' }, tab('https://bank.example/'))) as { token: string };
    const auth = await import('./auth');
    await auth.signOut();
    await expect(content.handleFrame({ type: 'frame:fill', frameId: 0, token, id: mine.id }, framePage)).rejects.toMatchObject({ code: 'locked' });
    expect(chromeFake.tabs.sent).toHaveLength(0);
  });

  it('I4: an expired session is locked when used, not revived', async () => {
    const { content, mine } = await setup();
    await chromeFake.storage.session.set({ lastActivity: Date.now() - 31 * 24 * 60 * 60_000 });
    const { token } = (await content.handleContent({ type: 'cs:openMenu', mode: 'fill' }, tab('https://bank.example/'))) as { token: string };
    await expect(content.handleFrame({ type: 'frame:fill', frameId: 0, token, id: mine.id }, framePage)).rejects.toMatchObject({ code: 'locked' });
    expect(chromeFake.storage.session.data.vaultKey).toBeUndefined();
  });

  it('I2: empty username with the saved password → no prompt; with a new password → update the only match', async () => {
    const { content } = await setup();
    expect((await capture(content, 'https://bank.example/step2', '', 'Mine-pw')).token).toBeNull();
    const { token } = await capture(content, 'https://bank.example/step2', '', 'Changed-pw');
    expect(token).not.toBeNull();
    const info = (await content.handleFrame({ type: 'frame:saveInfo', frameId: 0, token: token!, slot: 'bar' }, framePage)) as { decision: string; username: string };
    expect(info).toMatchObject({ decision: 'update', username: 'Mine-user' });
  });

  it('I7: no prompt when signed out; a never-save site does not prompt even while locked', async () => {
    const { content } = await setup();
    const vault = await import('./vault');
    const store = await vault.getStore();
    const { getSettings } = await import('@my-password/core');
    const { id, data } = getSettings(store.items());
    await store.save(id, { ...data, neverSave: ['other.example'] });
    await vault.lock();
    expect((await capture(content, 'https://login.other.example/', 'x', 'y')).token).toBeNull();
    expect((await capture(content, 'https://bank.example/', 'new', 'pw')).token).not.toBeNull(); // locked: ask to unlock
    await (await import('./auth')).signOut();
    expect((await capture(content, 'https://bank.example/', 'new', 'pw')).token).toBeNull();
  });

  it('M3: the step-two password is not offered on an http page for an https login', async () => {
    const { content, mine } = await setup();
    chromeFake.tabs.sendMessage = async () => ({ filledPassword: false });
    const { token } = (await content.handleContent({ type: 'cs:openMenu', mode: 'fill' }, tab('https://bank.example/step1'))) as { token: string };
    await content.handleFrame({ type: 'frame:fill', frameId: 0, token, id: mine.id }, framePage);
    expect(await content.handleContent({ type: 'cs:pending' }, tab('http://bank.example/step2'))).toBeNull();
  });

  it('M7: without a configured web URL the server origin is still excluded', async () => {
    const { content } = await setup();
    await chromeFake.storage.local.set({ serverUrl: 'https://vault.example', config: { oidcIssuer: 'http://id.test', extensionClientId: 'ext', webUrl: '' } });
    expect(await content.handleContent({ type: 'cs:hello' }, tab('https://vault.example/'))).toMatchObject({ disabled: true });
  });
});

describe('2FA codes', () => {
  it('fills a code only from a login saved for the frame site', async () => {
    const { content, mine, other } = await setup();
    const vault = await import('./vault');
    const store = await vault.getStore();
    for (const it of [mine, other]) {
      const cur = store.get(it.id)!;
      await store.save(it.id, { ...(cur.data as LoginData), totp: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' }, cur.revision);
    }
    const { token } = (await content.handleContent({ type: 'cs:openMenu', mode: 'otp' }, tab('https://bank.example/2fa'))) as { token: string };
    const listed = (await content.handleFrame({ type: 'frame:list', frameId: 0, token }, framePage)) as { items: { id: string }[] };
    expect(listed.items.map((i) => i.id)).toEqual([mine.id]);
    await expect(content.handleFrame({ type: 'frame:fillOtp', frameId: 0, token, id: other.id }, framePage)).rejects.toMatchObject({ code: 'not_found' });
    await content.handleFrame({ type: 'frame:fillOtp', frameId: 0, token, id: mine.id }, framePage);
    const sent = chromeFake.tabs.sent.at(-1)!.msg as { type: string; code: string };
    expect(sent.type).toBe('fillOtp');
    expect(sent.code).toMatch(/^\d{6}$/);
  });
});

describe('minor hardening', () => {
  it('fills go to the exact document that opened the menu', async () => {
    const { content, mine } = await setup();
    const sender = { ...tab('https://bank.example/'), documentId: 'doc-1' } as chrome.runtime.MessageSender;
    const { token } = (await content.handleContent({ type: 'cs:openMenu', mode: 'fill' }, sender)) as { token: string };
    await content.handleFrame({ type: 'frame:fill', frameId: 0, token, id: mine.id }, framePage);
    expect(chromeFake.tabs.sent.at(-1)).toMatchObject({ frameId: 0, documentId: 'doc-1' });
  });

  it('the save bar is offered at most twice for the same capture', async () => {
    const { content } = await setup();
    const first = (await content.handleContent({ type: 'cs:capture', username: 'n', password: 'p' }, tab('https://bank.example/'))) as { token: string | null };
    expect(first.token).not.toBeNull();
    const second = (await content.handleContent({ type: 'cs:pendingSave' }, tab('https://bank.example/next'))) as { token: string | null };
    expect(second.token).not.toBeNull();
    const third = (await content.handleContent({ type: 'cs:pendingSave' }, tab('https://bank.example/again'))) as { token: string | null };
    expect(third.token).toBeNull();
  });
});

describe('keys forwarded to the menu', () => {
  const page = 'https://bank.example/login';
  const opener = (extra: Partial<chrome.runtime.MessageSender> = {}) => ({ ...tab(page), documentId: 'doc-page', ...extra }) as chrome.runtime.MessageSender;
  const menuFrame = { ...framePage, frameId: 12, documentId: 'doc-menu' } as chrome.runtime.MessageSender;
  const key = (content: Awaited<ReturnType<typeof setup>>['content'], k: string, sender = opener()) => content.handleContent({ type: 'cs:menuKey', key: k as 'down' }, sender);

  async function open() {
    const s = await setup();
    const { token } = (await s.content.handleContent({ type: 'cs:openMenu', mode: 'fill' }, opener())) as { token: string };
    return { ...s, token };
  }

  it('reach only the extension frame that presented the menu token, and carry nothing but the key', async () => {
    const { content, token } = await open();
    await content.handleFrame({ type: 'frame:list', frameId: 0, token }, menuFrame);
    expect(await key(content, 'enter')).toEqual({ delivered: true });
    expect(chromeFake.tabs.sent).toEqual([{ tabId: 7, frameId: 12, documentId: 'doc-menu', msg: { type: 'menu:key', key: 'enter', token } }]);
  });

  it('are dropped until the menu frame has identified itself', async () => {
    const { content } = await open();
    expect(await key(content, 'enter')).toEqual({ delivered: false });
    expect(chromeFake.tabs.sent).toHaveLength(0);
  });

  it('are dropped when no menu is open', async () => {
    const { content } = await setup();
    expect(await key(content, 'down')).toEqual({ delivered: false });
    expect(chromeFake.tabs.sent).toHaveLength(0);
  });

  it('are refused from another frame or another document of the tab', async () => {
    const { content, token } = await open();
    await content.handleFrame({ type: 'frame:list', frameId: 0, token }, menuFrame);
    expect(await key(content, 'enter', opener({ frameId: 4 }))).toEqual({ delivered: false });
    expect(await key(content, 'enter', opener({ documentId: 'doc-after-navigation' }))).toEqual({ delivered: false });
    expect(await key(content, 'enter', { ...opener(), tab: { id: 8 } as chrome.tabs.Tab })).toEqual({ delivered: false });
    expect(chromeFake.tabs.sent).toHaveLength(0);
  });

  it('accept only the three menu keys', async () => {
    const { content, token } = await open();
    await content.handleFrame({ type: 'frame:list', frameId: 0, token }, menuFrame);
    for (const bad of ['fill', 'Enter', '', 'a']) await expect(key(content, bad)).rejects.toMatchObject({ code: 'bad_key' });
    expect(chromeFake.tabs.sent).toHaveLength(0);
  });

  it('stop once the menu has been used', async () => {
    const { content, token, mine } = await open();
    await content.handleFrame({ type: 'frame:list', frameId: 0, token }, menuFrame);
    await content.handleFrame({ type: 'frame:fill', frameId: 0, token, id: mine.id }, menuFrame);
    chromeFake.tabs.sent.length = 0;
    expect(await key(content, 'enter')).toEqual({ delivered: false });
    expect(chromeFake.tabs.sent).toHaveLength(0);
  });
});

describe('unlocking from the page', () => {
  it('opens the extension popup, or a small window when the browser cannot', async () => {
    const { content } = await setup();
    await (await import('./vault')).lock();
    const { token } = (await content.handleContent({ type: 'cs:openMenu', mode: 'fill' }, tab('https://bank.example/'))) as { token: string };
    expect(await content.handleFrame({ type: 'frame:openUnlock', frameId: 0, token }, framePage)).toEqual({ via: 'popup' });
    expect(chromeFake.action.popups).toBe(1);
    chromeFake.action.failOpenPopup = true;
    expect(await content.handleFrame({ type: 'frame:openUnlock', frameId: 0, token }, framePage)).toEqual({ via: 'window' });
    expect(chromeFake.windows.created).toEqual([expect.objectContaining({ url: 'chrome-extension://test/popup.html', type: 'popup' })]);
    // Nothing was sent into the page, and the vault is still locked.
    expect(chromeFake.tabs.sent).toHaveLength(0);
    expect(chromeFake.storage.session.data.vaultKey).toBeUndefined();
  });

  it('needs the menu token like every other frame message', async () => {
    const { content } = await setup();
    await content.handleContent({ type: 'cs:openMenu', mode: 'fill' }, tab('https://bank.example/'));
    await expect(content.handleFrame({ type: 'frame:openUnlock', frameId: 0, token: 'guess' }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
    expect(chromeFake.action.popups).toBe(0);
  });
});

describe('save bar', () => {
  const bar = (token: string) => ({ frameId: 0, token, slot: 'bar' as const });
  async function captured(username = 'newbie', password = 'typed-pw') {
    const s = await setup();
    const { token } = (await s.content.handleContent({ type: 'cs:capture', username, password }, tab('https://shop.example/login'))) as { token: string };
    return { ...s, token };
  }

  it('saves with the name and username the person edited', async () => {
    const { content, token } = await captured();
    expect(await content.handleFrame({ type: 'frame:saveInfo', ...bar(token) }, framePage)).toMatchObject({ decision: 'save', name: 'shop.example', username: 'newbie' });
    expect(await content.handleFrame({ type: 'frame:save', categoryId: null, name: '  Cửa hàng  ', username: 'newbie@mail', ...bar(token) }, framePage)).toEqual({ ok: true, done: 'save' });
    const store = await (await import('./vault')).getStore();
    const saved = store.items().map((i) => i.data).find((d) => d.kind === 'login' && d.name === 'Cửa hàng') as LoginData;
    expect(saved).toMatchObject({ username: 'newbie@mail', password: 'typed-pw', urls: [{ url: 'https://shop.example', match: 'domain' }] });
  });

  it('falls back to the site name and the captured username', async () => {
    const { content, token } = await captured();
    await content.handleFrame({ type: 'frame:save', categoryId: null, name: '   ', ...bar(token) }, framePage);
    const store = await (await import('./vault')).getStore();
    expect(store.items().map((i) => i.data).find((d) => d.kind === 'login' && d.name === 'shop.example')).toMatchObject({ username: 'newbie' });
  });

  it('stays open after saving so it can confirm, then closes on request', async () => {
    const { content, token } = await captured();
    await content.handleFrame({ type: 'frame:save', categoryId: null, ...bar(token) }, framePage);
    expect(chromeFake.tabs.sent.filter((m) => (m.msg as { type: string }).type === 'closeBar')).toHaveLength(0);
    await content.handleFrame({ type: 'frame:close', ...bar(token) }, framePage);
    expect(chromeFake.tabs.sent.at(-1)).toMatchObject({ msg: { type: 'closeBar' } });
    await expect(content.handleFrame({ type: 'frame:saveInfo', ...bar(token) }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
  });

  it('an update keeps the name and username of the saved login', async () => {
    const s = await setup();
    const { token } = (await s.content.handleContent({ type: 'cs:capture', username: 'Mine-user', password: 'changed' }, tab('https://bank.example/login'))) as { token: string };
    expect(await s.content.handleFrame({ type: 'frame:saveInfo', ...bar(token) }, framePage)).toMatchObject({ decision: 'update', name: 'Mine', username: 'Mine-user' });
    expect(await s.content.handleFrame({ type: 'frame:save', categoryId: null, name: 'Hijacked', username: 'someone', ...bar(token) }, framePage)).toMatchObject({ done: 'update' });
    const store = await (await import('./vault')).getStore();
    expect(store.get(s.mine.id)!.data).toMatchObject({ name: 'Mine', username: 'Mine-user', password: 'changed' });
  });

  it('shows the typed password only to the bar that holds the token', async () => {
    const { content, token } = await captured();
    expect(await content.handleFrame({ type: 'frame:revealPending', ...bar(token) }, framePage)).toEqual({ password: 'typed-pw' });
    await expect(content.handleFrame({ type: 'frame:revealPending', frameId: 0, token: 'guess', slot: 'bar' }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
    const menu = (await content.handleContent({ type: 'cs:openMenu', mode: 'fill' }, tab('https://shop.example/login'))) as { token: string };
    await expect(content.handleFrame({ type: 'frame:revealPending', frameId: 0, token: menu.token }, framePage)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('the menu unlocks the vault and adjusts the generator by itself', () => {
  const open = async (content: Awaited<ReturnType<typeof setup>>['content'], passwordField = true) =>
    ((await content.handleContent({ type: 'cs:openMenu', mode: 'fill', passwordField }, tab('https://bank.example/login'))) as { token: string }).token;

  it('unlocks with the master password typed in the menu', async () => {
    const { content } = await setup();
    const vault = await import('./vault');
    await vault.lock();
    const token = await open(content);
    expect(await content.handleFrame({ type: 'frame:list', frameId: 0, token }, framePage)).toMatchObject({ status: 'locked', items: [] });
    await content.handleFrame({ type: 'frame:unlock', frameId: 0, token, password: 'pw-123456789' }, framePage);
    expect(await content.handleFrame({ type: 'frame:list', frameId: 0, token }, framePage)).toMatchObject({ status: 'unlocked', items: [{ name: 'Mine' }] });
  });

  it('a wrong master password in the menu leaves the vault locked', async () => {
    const { content } = await setup();
    await (await import('./vault')).lock();
    const token = await open(content);
    await expect(content.handleFrame({ type: 'frame:unlock', frameId: 0, token, password: 'nope' }, framePage)).rejects.toMatchObject({ code: 'wrong_password' });
    await expect(content.handleFrame({ type: 'frame:unlock', frameId: 0, token, password: 42 as unknown as string }, framePage)).rejects.toMatchObject({ code: 'wrong_password' });
    expect(await content.handleFrame({ type: 'frame:list', frameId: 0, token }, framePage)).toMatchObject({ status: 'locked' });
  });

  it('only a menu the content script opened can try a master password', async () => {
    const { content } = await setup();
    await (await import('./vault')).lock();
    await expect(content.handleFrame({ type: 'frame:unlock', frameId: 0, token: 'guess', password: 'pw-123456789' }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
    expect(await (await import('./vault')).localStatus()).toBe('locked');
  });

  it('asks the page frame that holds the menu to move the keyboard into it', async () => {
    const { content } = await setup();
    const token = await open(content);
    await content.handleFrame({ type: 'frame:focus', frameId: 0, token }, framePage);
    expect(chromeFake.tabs.sent).toEqual([{ tabId: 7, frameId: 0, msg: { type: 'focusMenu' } }]);
  });

  it('generates with the options chosen in the menu, repaired if out of range', async () => {
    const { content } = await setup();
    const token = await open(content);
    const { DEFAULT_GENERATOR } = await import('@my-password/core');
    expect(await content.handleFrame({ type: 'frame:generatorOptions', frameId: 0, token }, framePage)).toEqual(DEFAULT_GENERATOR);
    const digits = { ...DEFAULT_GENERATOR, chars: { ...DEFAULT_GENERATOR.chars, length: 12, upper: false, lower: false, symbols: false, minSymbols: 0 } };
    const made = (await content.handleFrame({ type: 'frame:generate', frameId: 0, token, options: digits }, framePage)) as { password: string };
    expect(made.password).toMatch(/^\d{12}$/);
    const huge = (await content.handleFrame({ type: 'frame:generate', frameId: 0, token, options: { ...digits, chars: { ...digits.chars, length: 100_000 } } }, framePage)) as { password: string };
    expect(huge.password.length).toBeLessThanOrEqual(128);
  });

  it('keeps the options chosen in the menu in the vault, for every other surface', async () => {
    const { content } = await setup();
    const token = await open(content);
    const { DEFAULT_GENERATOR } = await import('@my-password/core');
    const words = { ...DEFAULT_GENERATOR, mode: 'words' as const };
    await content.handleFrame({ type: 'frame:setGeneratorOptions', frameId: 0, token, options: words }, framePage);
    expect(await (await import('./vault')).generatorOptions()).toEqual(words);
    expect(await content.handleFrame({ type: 'frame:generatorOptions', frameId: 0, token }, framePage)).toEqual(words);
  });

  it('a menu that offers no new password cannot change the generator', async () => {
    const { content } = await setup();
    const token = await open(content, false);
    const { DEFAULT_GENERATOR } = await import('@my-password/core');
    await expect(content.handleFrame({ type: 'frame:setGeneratorOptions', frameId: 0, token, options: { ...DEFAULT_GENERATOR, mode: 'words' } }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
    expect(await (await import('./vault')).generatorOptions()).toEqual(DEFAULT_GENERATOR);
  });
});
