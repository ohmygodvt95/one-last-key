import { ApiClient, type LoginData, createVault } from '@my-password/core';
import { FakeServer } from '@my-password/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { installFakeChrome } from '../test/fakeChrome';
import { badgeState } from './badge';

const FAST = { memoryKiB: 1024, iterations: 1, parallelism: 1 };
const login = (name: string, url: string): LoginData => ({ kind: 'login', name, urls: [{ url, match: 'domain' }], username: `${name}-user`, password: `${name}-pw`, notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null });

describe('badgeState', () => {
  it('shows the number of matching logins and nothing for none', () => {
    expect(badgeState('unlocked', 0)).toEqual({ text: '', locked: false });
    expect(badgeState('unlocked', 3)).toEqual({ text: '3', locked: false });
    expect(badgeState('unlocked', 99)).toEqual({ text: '99', locked: false });
    expect(badgeState('unlocked', 250)).toEqual({ text: '99+', locked: false });
  });
  it('shows no count unless the vault is unlocked, and marks the locked state', () => {
    expect(badgeState('locked', 5)).toEqual({ text: '', locked: true });
    expect(badgeState('signedOut', 5)).toEqual({ text: '', locked: false });
    expect(badgeState('noServer', 5)).toEqual({ text: '', locked: false });
  });
});

async function setup() {
  vi.resetModules();
  const chromeFake = installFakeChrome();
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
  const badge = await import('./badge');
  vault.onVaultChange(() => void badge.refreshBadges());
  await vault.unlock('pw-123456789');
  const store = await vault.getStore();
  await store.save(null, login('Bank', 'https://bank.example'));
  await store.save(null, login('Bank 2', 'https://login.bank.example'));
  await store.save(null, login('Other', 'https://other.example'));
  chromeFake.tabs.list = [
    { id: 1, url: 'https://www.bank.example/signin' },
    { id: 2, url: 'https://nothing.example/' },
    { id: 3, url: 'chrome://extensions' },
  ];
  return { chromeFake, vault, badge };
}

describe('toolbar badge', () => {
  it('counts the logins of each tab and says nothing else', async () => {
    const { chromeFake, badge } = await setup();
    await badge.refreshBadges();
    expect(chromeFake.action.text).toMatchObject({ 1: '2', 2: '', 3: '' });
    // Only a count ever reaches the badge or the tooltip.
    const said = JSON.stringify(chromeFake.action.calls);
    for (const secret of ['Bank', 'bank.example', '-user', '-pw']) expect(said).not.toContain(secret);
  });

  it('follows the tab to another page', async () => {
    const { chromeFake, badge } = await setup();
    await badge.refreshBadge(1, 'https://www.bank.example/');
    expect(chromeFake.action.text[1]).toBe('2');
    await badge.refreshBadge(1, 'https://other.example/a');
    expect(chromeFake.action.text[1]).toBe('1');
    await badge.refreshBadge(1, 'about:blank');
    expect(chromeFake.action.text[1]).toBe('');
  });

  it('clears every tab and switches the icon when the vault locks', async () => {
    const { chromeFake, vault, badge } = await setup();
    await badge.refreshBadges();
    expect(chromeFake.action.icon).toMatch(/icon-16\.png$/);
    await vault.lock();
    await badge.settled();
    expect(chromeFake.action.text).toMatchObject({ 1: '', 2: '', 3: '' });
    expect(chromeFake.action.icon).toMatch(/icon-locked-16\.png$/);
  });

  it('clears on sign-out and goes back to the plain icon', async () => {
    const { chromeFake, vault, badge } = await setup();
    await badge.refreshBadges();
    await chromeFake.storage.local.remove(['tokens', 'account', 'snapshot']);
    await vault.lock();
    await badge.settled();
    expect(chromeFake.action.text).toMatchObject({ 1: '', 2: '', 3: '' });
    expect(chromeFake.action.icon).toMatch(/icon-16\.png$/);
  });

  it('updates when a login for the page is saved', async () => {
    const { chromeFake, vault, badge } = await setup();
    await badge.refreshBadges();
    await (await vault.getStore()).save(null, login('New', 'https://nothing.example'));
    await badge.settled();
    expect(chromeFake.action.text[2]).toBe('1');
  });
});
