import { describe, expect, it } from 'vitest';
import type { LoginData, VaultItem } from './items';
import { matchLogin, matchingLogins } from './match';

const login = (urls: [string, 'domain' | 'host'][], over: Partial<LoginData> = {}): LoginData => ({
  kind: 'login', name: 'x', urls: urls.map(([url, match]) => ({ url, match })), username: 'u', password: 'p', notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null, ...over,
});

describe('matchLogin', () => {
  it('domain match ignores subdomain', () => {
    expect(matchLogin(login([['https://accounts.google.com', 'domain']]), 'https://mail.google.com/x')).toEqual({ matches: true, insecure: false });
    expect(matchLogin(login([['github.com', 'domain']]), 'https://github.com/login').matches).toBe(true);
  });
  it('host match is exact', () => {
    const l = login([['https://app.example.com', 'host']]);
    expect(matchLogin(l, 'https://app.example.com/login').matches).toBe(true);
    expect(matchLogin(l, 'https://www.example.com/login').matches).toBe(false);
  });
  it('different sites do not match', () => {
    expect(matchLogin(login([['https://example.com', 'domain']]), 'https://example.co.uk').matches).toBe(false);
    expect(matchLogin(login([['https://evil-example.com', 'domain']]), 'https://example.com').matches).toBe(false);
    expect(matchLogin(login([['http://localhost:8090', 'domain']]), 'http://127.0.0.1:8091').matches).toBe(false);
  });
  it('https item on http page is insecure', () => {
    expect(matchLogin(login([['https://example.com', 'domain']]), 'http://example.com/login')).toEqual({ matches: true, insecure: true });
    expect(matchLogin(login([['http://example.com', 'domain']]), 'https://example.com').insecure).toBe(false);
  });
  it('invalid urls never match', () => {
    expect(matchLogin(login([['not a url', 'domain']]), 'https://example.com').matches).toBe(false);
    expect(matchLogin(login([['https://example.com', 'domain']]), 'chrome://settings').matches).toBe(false);
    expect(matchLogin(login([]), 'https://example.com').matches).toBe(false);
  });
});

describe('matchingLogins', () => {
  it('trash excluded and favorites first', () => {
    const mk = (id: string, name: string, favorite = false, deletedAt: string | null = null): VaultItem => ({ id, revision: 1, deletedAt, data: login([['https://example.com', 'domain']], { name, favorite }) });
    const items: VaultItem[] = [mk('1', 'Bravo'), mk('2', 'Alpha'), mk('3', 'Zulu', true), mk('4', 'Gone', false, '2026-01-01'), { id: 'c', revision: 1, deletedAt: null, data: { kind: 'category', name: 'example.com' } }];
    expect(matchingLogins(items, 'https://www.example.com').map((m) => m.item.id)).toEqual(['3', '2', '1']);
  });
  it('archived logins are never offered', () => {
    const items: VaultItem[] = [
      { id: '1', revision: 1, deletedAt: null, data: login([['https://example.com', 'domain']], { name: 'Live' }) },
      { id: '2', revision: 1, deletedAt: null, data: login([['https://example.com', 'domain']], { name: 'Archived', archived: true }) },
    ];
    expect(matchingLogins(items, 'https://example.com').map((m) => m.item.id)).toEqual(['1']);
  });
});
