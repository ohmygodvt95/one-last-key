export type RuntimeConfig = {
  apiUrl: string;
  oidcAuthority: string;
  oidcClientId: string;
  /** The server signs people in with Google only: skip Keycloak's own login form. */
  googleLogin: boolean;
  /** The Google Tag Manager container to load (GTM_ID on the server), or null. */
  gtmId: string | null;
};

type Env = { VITE_API_URL?: string; VITE_OIDC_AUTHORITY?: string; VITE_OIDC_CLIENT_ID?: string; VITE_GOOGLE_LOGIN?: string };

/** Build-time settings (development) or, when absent, the server's public
 * config, so one production build works on any domain. */
export async function loadConfig(
  env: Env = import.meta.env as Env,
  fetchImpl: typeof fetch = (...a) => fetch(...a),
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<RuntimeConfig> {
  const apiUrl = (env.VITE_API_URL ?? '').replace(/\/+$/, '');
  if (env.VITE_OIDC_AUTHORITY) {
    return { apiUrl, oidcAuthority: env.VITE_OIDC_AUTHORITY, oidcClientId: env.VITE_OIDC_CLIENT_ID ?? 'vault-web', googleLogin: env.VITE_GOOGLE_LOGIN === 'true', gtmId: null };
  }
  let res = await fetchImpl(`${apiUrl}/api/v1/config`);
  for (let i = 0; res.status === 429 && i < 4; i++) {
    const after = Number(res.headers.get('Retry-After'));
    await sleep((Number.isFinite(after) && after > 0 ? Math.min(after, 30) : 2 ** i) * 1000);
    res = await fetchImpl(`${apiUrl}/api/v1/config`);
  }
  if (!res.ok) throw new Error(`config: server returned ${res.status}`);
  const c = (await res.json()) as { oidcIssuer: string; webClientId?: string; googleLogin?: boolean; gtmId?: string };
  return { apiUrl, oidcAuthority: c.oidcIssuer, oidcClientId: c.webClientId || 'vault-web', googleLogin: c.googleLogin === true, gtmId: typeof c.gtmId === 'string' && c.gtmId ? c.gtmId : null };
}

/** Extra sign-in parameters: Keycloak's kc_idp_hint jumps straight to Google. */
export function signinArgs(googleLogin: boolean): { extraQueryParams?: Record<string, string> } {
  return googleLogin ? { extraQueryParams: { kc_idp_hint: 'google' } } : {};
}
