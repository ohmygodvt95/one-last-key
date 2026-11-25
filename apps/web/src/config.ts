export type RuntimeConfig = { apiUrl: string; oidcAuthority: string; oidcClientId: string };

type Env = { VITE_API_URL?: string; VITE_OIDC_AUTHORITY?: string; VITE_OIDC_CLIENT_ID?: string };

/** Build-time settings (development) or, when absent, the server's public
 * config, so one production build works on any domain. */
export async function loadConfig(env: Env = import.meta.env as Env, fetchImpl: typeof fetch = (...a) => fetch(...a)): Promise<RuntimeConfig> {
  const apiUrl = (env.VITE_API_URL ?? '').replace(/\/+$/, '');
  if (env.VITE_OIDC_AUTHORITY) {
    return { apiUrl, oidcAuthority: env.VITE_OIDC_AUTHORITY, oidcClientId: env.VITE_OIDC_CLIENT_ID ?? 'vault-web' };
  }
  const res = await fetchImpl(`${apiUrl}/api/v1/config`);
  if (!res.ok) throw new Error(`config: server returned ${res.status}`);
  const c = (await res.json()) as { oidcIssuer: string; webClientId?: string };
  return { apiUrl, oidcAuthority: c.oidcIssuer, oidcClientId: c.webClientId || 'vault-web' };
}
