import { ApiClient, type CardData, type LoginData, type ProfileData, createVault, emptyProfile } from '@my-password/core';
import { FakeServer } from '@my-password/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { installFakeChrome } from '../test/fakeChrome';

// Payment cards and archived items in the service worker: what the popup and the in-page menu get to see and do.

const FAST = { memoryKiB: 1024, iterations: 1, parallelism: 1 };
let chromeFake: ReturnType<typeof installFakeChrome>;
const login = (name: string, url: string, over: Partial<LoginData> = {}): LoginData => ({ kind: 'login', name, urls: [{ url, match: 'domain' }], username: `${name}-user`, password: `${name}-pw`, notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null, ...over });
const card = (name: string, over: Partial<CardData> = {}): CardData => ({ kind: 'card', name, cardholder: 'NGUYEN VAN AN', number: '4111111111111111', expMonth: '03', expYear: '2031', cvv: '737', notes: 'thẻ phụ', categoryId: null, favorite: false, ...over });
const SHOP = 'https://shop.example/checkout';
const tab = (url: string, extra: Partial<chrome.runtime.MessageSender> = {}) => ({ id: 'test', url, frameId: 0, tab: { id: 7 } as chrome.tabs.Tab, documentId: 'doc-page', ...extra }) as chrome.runtime.MessageSender;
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
  return { vault, store, content: await import('./content'), badge: await import('./badge') };
}

type Listed = { mode: string; items: { id: string; name: string; username: string; insecure: boolean }[] };
async function openMenu(content: Awaited<ReturnType<typeof setup>>['content'], mode: 'fill' | 'card' | 'profile' | 'otp', url = SHOP) {
  await content.handleContent({ type: 'cs:hello' }, tab(url));
  const { token } = (await content.handleContent({ type: 'cs:openMenu', mode }, tab(url))) as { token: string };
  const listed = (await content.handleFrame({ type: 'frame:list', frameId: 0, token }, framePage)) as Listed;
  return { token, listed };
}

describe('payment cards', () => {
  it('the popup list carries cards without their number or security code', async () => {
    const { vault, store } = await setup();
    const visa = await store.save(null, card('Thẻ Visa', { favorite: true }));
    await store.save(null, login('Shop', 'https://shop.example'));
    const res = await vault.list(SHOP);
    const row = res.all.find((i) => i.id === visa.id)!;
    expect(row).toMatchObject({ kind: 'card', name: 'Thẻ Visa', favorite: true, hasTotp: false, card: { brand: 'Visa', last4: '1111', cardholder: 'NGUYEN VAN AN', expiry: '03/31', hasCvv: true } });
    expect(res.all.map((i) => i.kind).sort()).toEqual(['card', 'login']);
    expect(res.current.map((i) => i.kind)).toEqual(['login']); // "this page" stays about logins
    const wire = JSON.stringify(res);
    expect(wire).not.toContain('4111111111111111');
    expect(wire).not.toContain('737');
  });

  it('a card written with missing fields still lists', async () => {
    const { vault, store } = await setup();
    await store.save(null, { kind: 'card', name: 'Half' } as unknown as CardData);
    expect((await vault.list(null)).all[0]).toMatchObject({ kind: 'card', name: 'Half', card: { brand: '', last4: '', cardholder: '', expiry: '', hasCvv: false } });
  });

  it('revealCard hands the secrets to the popup, marks the card used, and refuses anything that is not a live card', async () => {
    const { vault, store } = await setup();
    const visa = await store.save(null, card('Visa'));
    const l = await store.save(null, login('Shop', 'https://shop.example'));
    const archived = await store.save(null, card('Old', { archived: true }));
    expect(await vault.revealCard(visa.id)).toEqual({ number: '4111111111111111', cvv: '737' });
    expect((await vault.list(null)).recent).toEqual([visa.id]);
    await expect(vault.revealCard(l.id)).rejects.toMatchObject({ code: 'not_found' });
    await expect(vault.revealCard(archived.id)).rejects.toMatchObject({ code: 'not_found' });
    await store.remove(visa.id);
    await expect(vault.revealCard(visa.id)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('the in-page card menu lists name, brand and last four digits only', async () => {
    const { store, content } = await setup();
    const visa = await store.save(null, card('Thẻ Visa'));
    await store.save(null, card('Bỏ rồi', { archived: true }));
    const gone = await store.save(null, card('Đã xóa'));
    await store.remove(gone.id);
    const { listed } = await openMenu(content, 'card');
    expect(listed.mode).toBe('card');
    expect(listed.items).toEqual([{ id: visa.id, name: 'Thẻ Visa', username: 'Visa •••• 1111', insecure: false, seed: '' }]);
    expect(JSON.stringify(listed)).not.toContain('4111111111111111');
  });

  it('on a plain http page every card needs the second, confirming activation', async () => {
    const { store, content } = await setup();
    await store.save(null, card('Visa'));
    const { listed } = await openMenu(content, 'card', 'http://shop.example/checkout');
    expect(listed.items.map((i) => i.insecure)).toEqual([true]);
  });

  it('fills the card into the document that opened the menu, once', async () => {
    const { store, content, vault } = await setup();
    const visa = await store.save(null, card('Visa'));
    const { token } = await openMenu(content, 'card');
    await content.handleFrame({ type: 'frame:fillCard', frameId: 0, token, id: visa.id }, framePage);
    expect(chromeFake.tabs.sent).toEqual([{ tabId: 7, frameId: 0, documentId: 'doc-page', msg: { type: 'fillCard', card: { cardholder: 'NGUYEN VAN AN', number: '4111111111111111', expMonth: '03', expYear: '2031', cvv: '737' } } }]);
    expect((await vault.list(null)).recent).toEqual([visa.id]);
    // The token is spent: the same frame cannot fill again.
    await expect(content.handleFrame({ type: 'frame:fillCard', frameId: 0, token, id: visa.id }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
    expect(chromeFake.tabs.sent).toHaveLength(1);
  });

  it('refuses a card fill with a wrong token, a wrong frame, another menu mode, another tab, or an id that is not a live card', async () => {
    const { store, content } = await setup();
    const visa = await store.save(null, card('Visa'));
    const archived = await store.save(null, card('Old', { archived: true }));
    const l = await store.save(null, login('Shop', 'https://shop.example'));
    const p = await store.save(null, { ...emptyProfile(), name: 'Home', fullName: 'An' } satisfies ProfileData);

    const { token } = await openMenu(content, 'card');
    await expect(content.handleFrame({ type: 'frame:fillCard', frameId: 0, token: 'guess', id: visa.id }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
    await expect(content.handleFrame({ type: 'frame:fillCard', frameId: 3, token, id: visa.id }, framePage)).rejects.toMatchObject({ code: 'bad_menu' });
    await expect(content.handleFrame({ type: 'frame:fillCard', frameId: 0, token, id: visa.id }, { ...framePage, tab: { id: 8 } as chrome.tabs.Tab })).rejects.toMatchObject({ code: 'bad_menu' });
    for (const id of [archived.id, l.id, p.id, 'nope']) await expect(content.handleFrame({ type: 'frame:fillCard', frameId: 0, token, id }, framePage)).rejects.toMatchObject({ code: 'not_found' });
    // A card menu cannot be used to pull a login or a profile either.
    await expect(content.handleFrame({ type: 'frame:fillProfile', frameId: 0, token, id: p.id }, framePage)).rejects.toMatchObject({ code: 'not_found' });

    // A menu opened on a login, address or one-time-code field never yields a card.
    for (const mode of ['fill', 'profile', 'otp'] as const) {
      const other = await openMenu(content, mode);
      await expect(content.handleFrame({ type: 'frame:fillCard', frameId: 0, token: other.token, id: visa.id }, framePage)).rejects.toMatchObject({ code: 'not_found' });
    }
    expect(chromeFake.tabs.sent).toHaveLength(0);
  });

  it('a card fill is addressed to the opening document: after a navigation it reaches nobody', async () => {
    const { store, content } = await setup();
    const visa = await store.save(null, card('Visa'));
    await content.handleContent({ type: 'cs:hello' }, tab(SHOP));
    const { token } = (await content.handleContent({ type: 'cs:openMenu', mode: 'card' }, tab(SHOP, { documentId: 'doc-before' }))) as { token: string };
    await content.handleFrame({ type: 'frame:fillCard', frameId: 0, token, id: visa.id }, framePage);
    expect(chromeFake.tabs.sent.at(-1)).toMatchObject({ frameId: 0, documentId: 'doc-before' });
  });

  it('an unknown menu mode from a content script falls back to the login menu', async () => {
    const { store, content } = await setup();
    const visa = await store.save(null, card('Visa'));
    await content.handleContent({ type: 'cs:hello' }, tab(SHOP));
    const { token } = (await content.handleContent({ type: 'cs:openMenu', mode: 'cards' as never }, tab(SHOP))) as { token: string };
    const listed = (await content.handleFrame({ type: 'frame:list', frameId: 0, token }, framePage)) as Listed;
    expect(listed.mode).toBe('fill');
    await expect(content.handleFrame({ type: 'frame:fillCard', frameId: 0, token, id: visa.id }, framePage)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('archived items', () => {
  it('are not listed in the popup, not in "recent", and cannot be revealed, filled from the popup or asked for a code', async () => {
    const { vault, store } = await setup();
    const live = await store.save(null, login('Live', 'https://shop.example'));
    const old = await store.save(null, login('Old', 'https://shop.example', { totp: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' }));
    await vault.reveal(old.id);
    await store.save(old.id, { ...(old.data as LoginData), archived: true }, old.revision);

    const res = await vault.list(SHOP);
    expect(res.all.map((i) => i.id)).toEqual([live.id]);
    expect(res.current.map((i) => i.id)).toEqual([live.id]);
    expect(res.recent).toEqual([]);
    await expect(vault.reveal(old.id)).rejects.toMatchObject({ code: 'not_found' });
    await expect(vault.totpFor(old.id)).rejects.toMatchObject({ code: 'not_found' });
    chromeFake.tabs.list = [{ id: 5, url: SHOP }];
    await expect(vault.fillTab(old.id, { id: 5, url: SHOP })).rejects.toMatchObject({ code: 'not_found' });
    expect(chromeFake.tabs.sent).toHaveLength(0);
  });

  it('are not offered by the in-page menus and cannot be filled by id', async () => {
    const { store, content } = await setup();
    const live = await store.save(null, login('Live', 'https://shop.example'));
    const old = await store.save(null, login('Old', 'https://shop.example', { archived: true, totp: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' }));
    const profile = await store.save(null, { ...emptyProfile(), name: 'Old home', fullName: 'An', archived: true } satisfies ProfileData);

    const fill = await openMenu(content, 'fill');
    expect(fill.listed.items.map((i) => i.id)).toEqual([live.id]);
    await expect(content.handleFrame({ type: 'frame:fill', frameId: 0, token: fill.token, id: old.id }, framePage)).rejects.toMatchObject({ code: 'not_found' });

    const otp = await openMenu(content, 'otp');
    expect(otp.listed.items).toEqual([]);
    await expect(content.handleFrame({ type: 'frame:fillOtp', frameId: 0, token: otp.token, id: old.id }, framePage)).rejects.toMatchObject({ code: 'not_found' });

    const prof = await openMenu(content, 'profile');
    expect(prof.listed.items).toEqual([]);
    await expect(content.handleFrame({ type: 'frame:fillProfile', frameId: 0, token: prof.token, id: profile.id }, framePage)).rejects.toMatchObject({ code: 'not_found' });
    expect(chromeFake.tabs.sent).toHaveLength(0);
  });

  it('do not count in the badge', async () => {
    const { store, badge } = await setup();
    await store.save(null, login('Live', 'https://shop.example'));
    await store.save(null, login('Old', 'https://shop.example', { archived: true }));
    await badge.refreshBadge(1, SHOP);
    expect(chromeFake.action.text[1]).toBe('1');
  });

  it('a login archived after step one of a two-step sign-in is not auto-filled on step two', async () => {
    const { store, content } = await setup();
    const l = await store.save(null, login('Live', 'https://shop.example'));
    await chromeFake.storage.session.set({ pendingFill: { 7: { domain: 'shop.example', id: l.id, until: Date.now() + 60_000 } } });
    await store.save(l.id, { ...(l.data as LoginData), archived: true }, l.revision);
    expect(await content.handleContent({ type: 'cs:pending' }, tab('https://shop.example/step2'))).toBeNull();
  });

  it('an archived login does not turn a new sign-in into an "update" of it', async () => {
    const { store, content } = await setup();
    await store.save(null, login('Old', 'https://shop.example', { username: 'an', archived: true }));
    await content.handleContent({ type: 'cs:hello' }, tab('https://shop.example/login'));
    const { token } = (await content.handleContent({ type: 'cs:capture', username: 'an', password: 'new-pw' }, tab('https://shop.example/login'))) as { token: string };
    const info = (await content.handleFrame({ type: 'frame:saveInfo', frameId: 0, token, slot: 'bar' }, framePage)) as { decision: string };
    expect(info.decision).toBe('save');
  });
});

describe('2FA code for the popup', () => {
  it('returns the code, the seconds left and the period; peeking leaves "recent" alone', async () => {
    const { vault, store } = await setup();
    const l = await store.save(null, login('Shop', 'https://shop.example', { totp: 'otpauth://totp/Shop:an?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&period=60' }));
    const peek = await vault.totpFor(l.id, { peek: true });
    expect(peek.code).toMatch(/^\d{6}$/);
    expect(peek.period).toBe(60);
    expect(peek.remaining).toBeGreaterThan(0);
    expect(peek.remaining).toBeLessThanOrEqual(60);
    expect((await vault.list(null)).recent).toEqual([]);
    await vault.totpFor(l.id);
    expect((await vault.list(null)).recent).toEqual([l.id]);
  });
});
