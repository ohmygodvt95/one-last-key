import { describe, expect, it, vi } from 'vitest';
import { loadConfig, signinArgs } from './config';

describe('loadConfig', () => {
  it('uses build-time values when present', async () => {
    const f = vi.fn();
    expect(await loadConfig({ VITE_API_URL: 'http://api:8080', VITE_OIDC_AUTHORITY: 'http://kc/realms/x', VITE_OIDC_CLIENT_ID: 'web' }, f)).toEqual({ apiUrl: 'http://api:8080', oidcAuthority: 'http://kc/realms/x', oidcClientId: 'web', googleLogin: false });
    expect(f).not.toHaveBeenCalled();
  });

  it('asks the server when the build has no identity settings (production)', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ oidcIssuer: 'https://vault.example/auth/realms/my-password', webClientId: 'vault-web' })));
    expect(await loadConfig({}, f)).toEqual({ apiUrl: '', oidcAuthority: 'https://vault.example/auth/realms/my-password', oidcClientId: 'vault-web', googleLogin: false });
    expect(f).toHaveBeenCalledWith('/api/v1/config');
  });

  it('waits and retries when the server rate-limits the config request', async () => {
    let n = 0;
    const waits: number[] = [];
    const f = vi.fn(async () =>
      ++n < 3
        ? new Response('{"error":"rate_limited"}', { status: 429, headers: { 'Retry-After': '1' } })
        : new Response(JSON.stringify({ oidcIssuer: 'https://x/auth/realms/r', webClientId: 'w' })),
    );
    expect(await loadConfig({}, f, async (ms) => void waits.push(ms))).toMatchObject({ oidcAuthority: 'https://x/auth/realms/r' });
    expect(waits).toEqual([1000, 1000]);
  });

  it('passes on whether the server sends users straight to Google', async () => {
    const f = async () => new Response(JSON.stringify({ oidcIssuer: 'https://x/auth/realms/r', googleLogin: true }));
    expect((await loadConfig({}, f)).googleLogin).toBe(true);
    expect((await loadConfig({ VITE_OIDC_AUTHORITY: 'http://kc/realms/x', VITE_GOOGLE_LOGIN: 'true' }, f)).googleLogin).toBe(true);
  });

  it('fails clearly when the server is unreachable', async () => {
    await expect(loadConfig({}, async () => new Response('', { status: 502 }))).rejects.toThrow('config');
  });
});

describe('signinArgs', () => {
  it('asks Keycloak to go straight to Google only when enabled', () => {
    expect(signinArgs(true)).toEqual({ extraQueryParams: { kc_idp_hint: 'google' } });
    expect(signinArgs(false)).toEqual({});
  });
});
