import type { LoginData, VaultItem } from '@my-password/core';
import { describe, expect, it } from 'vitest';
import { codeTargets } from './addCode';

const login = (id: string, d: Partial<LoginData>): VaultItem =>
  ({ id, revision: 1, deletedAt: null, data: { kind: 'login', name: id, urls: [], username: '', password: '', notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null, ...d } }) as VaultItem;

describe('codeTargets', () => {
  const items = [
    login('gh-work', { name: 'GitHub work', username: 'work', urls: [{ url: 'https://github.com', match: 'domain' }] }),
    login('gh-me', { name: 'GitHub', username: 'Octo', urls: [{ url: 'https://github.com/login', match: 'domain' }], totp: 'JBSWY3DPEHPK3PXP' }),
    login('named', { name: 'github', username: 'x' }),
    login('other', { name: 'Mail', urls: [{ url: 'https://mail.example', match: 'domain' }] }),
  ];

  it('offers the logins of the open site and those named after the issuer, the one for this account first and picked', () => {
    const r = codeTargets(items, 'https://github.com/settings/2fa', 'GitHub', 'octo');
    expect(r.targets.map((x) => x.id)).toEqual(['gh-me', 'gh-work', 'named']);
    expect(r.targets[0]).toEqual({ id: 'gh-me', name: 'GitHub', username: 'Octo', url: 'https://github.com/login', hasTotp: true });
    expect(r.suggested).toBe('gh-me');
  });

  it('picks a login without a 2FA key when none is for this account', () => {
    expect(codeTargets(items, 'https://github.com/', 'GitHub', 'someone').suggested).toBe('gh-work');
  });

  it('suggests a new item when nothing fits', () => {
    expect(codeTargets(items, 'https://bank.example', 'Bank', 'me')).toEqual({ targets: [], suggested: null });
    expect(codeTargets(items, null, '', '')).toEqual({ targets: [], suggested: null });
  });
});

describe('saving a scanned key', () => {
  it('puts the waiting key into a login or a new one, once, and never after 10 minutes', async () => {
    const { ApiClient, createVault, parseTotp } = await import('@my-password/core');
    const { FakeServer } = await import('@my-password/core/testing');
    const { installFakeChrome } = await import('../test/fakeChrome');
    const { vi } = await import('vitest');
    const chromeFake = installFakeChrome();
    const srv = new FakeServer();
    globalThis.fetch = srv.fetch as typeof fetch;
    const api = new ApiClient('http://api.test', async () => 'tok', srv.fetch);
    const acct = await api.getAccount();
    await api.setup((await createVault(acct.id, 'correct horse 1', { memoryKiB: 1024, iterations: 1, parallelism: 1 })).setup);
    await chromeFake.storage.local.set({
      serverUrl: 'http://api.test',
      config: { oidcIssuer: 'http://id.test', extensionClientId: 'ext', webUrl: '' },
      tokens: { access: 'tok', refresh: 'r', accessExp: Date.now() + 3_600_000, email: 'tok@x.com' },
    });
    vi.resetModules();
    const v = await import('./vault');
    const a = await import('./addCode');
    await v.unlock('correct horse 1');
    const store = await v.getStore();
    const gh = await store.save(null, { kind: 'login', name: 'GitHub', urls: [{ url: 'https://github.com', match: 'domain' }], username: 'octo', password: 'pw', notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null });

    const uri = 'otpauth://totp/GitHub:octo?secret=JBSWY3DPEHPK3PXP&issuer=GitHub';
    const draft = await a.prepareKey({ uri, issuer: 'GitHub', account: 'octo' }, 'https://github.com/settings');
    expect(draft).toEqual({ issuer: 'GitHub', account: 'octo', pageUrl: 'https://github.com/settings', targets: [expect.objectContaining({ id: gh.id })], suggested: gh.id });
    expect(JSON.stringify(draft)).not.toContain('JBSWY3DP'); // the popup never sees the key
    expect(await a.saveCode({ id: gh.id })).toEqual({ id: gh.id });
    const saved = store.get(gh.id)!.data as { totp?: string; password: string };
    expect(saved).toMatchObject({ totp: uri, password: 'pw' });
    await expect(a.saveCode({ id: gh.id })).rejects.toMatchObject({ code: 'scan_expired' });

    await a.checkTypedKey('jbsw y3dp ehpk 3pxp', null);
    const { id } = await a.saveCode({ name: 'Bank', url: 'https://bank.example', username: 'me' });
    expect(store.get(id)!.data).toMatchObject({ kind: 'login', name: 'Bank', username: 'me', totp: 'JBSWY3DPEHPK3PXP', urls: [{ url: 'https://bank.example', match: 'domain' }] });
    expect(parseTotp('JBSWY3DPEHPK3PXP')).toBeTruthy();

    await a.checkTypedKey('JBSWY3DPEHPK3PXP', null);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60_000);
    await expect(a.saveCode({ id })).rejects.toMatchObject({ code: 'scan_expired' });
    vi.restoreAllMocks();
  });
});
