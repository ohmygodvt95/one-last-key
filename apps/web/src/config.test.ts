import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from './config';

describe('loadConfig', () => {
  it('uses build-time values when present', async () => {
    const f = vi.fn();
    expect(await loadConfig({ VITE_API_URL: 'http://api:8080', VITE_OIDC_AUTHORITY: 'http://kc/realms/x', VITE_OIDC_CLIENT_ID: 'web' }, f)).toEqual({ apiUrl: 'http://api:8080', oidcAuthority: 'http://kc/realms/x', oidcClientId: 'web' });
    expect(f).not.toHaveBeenCalled();
  });

  it('asks the server when the build has no identity settings (production)', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ oidcIssuer: 'https://vault.example/auth/realms/my-password', webClientId: 'vault-web' })));
    expect(await loadConfig({}, f)).toEqual({ apiUrl: '', oidcAuthority: 'https://vault.example/auth/realms/my-password', oidcClientId: 'vault-web' });
    expect(f).toHaveBeenCalledWith('/api/v1/config');
  });

  it('fails clearly when the server is unreachable', async () => {
    await expect(loadConfig({}, async () => new Response('', { status: 502 }))).rejects.toThrow('config');
  });
});
