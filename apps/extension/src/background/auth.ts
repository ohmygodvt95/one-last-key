import { b64urlEncode, randomBytes } from '@my-password/core';
import { RpcError } from '../shared/messages';
import { type PublicConfig, type Tokens, getLocal, getSession, removeLocal, removeSession, setLocal, setSession } from './storage';

export const normalizeServer = (url: string) => {
  const u = new URL(url.trim());
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new RpcError('invalid_url');
  return u.origin;
};

export async function loadConfig(serverUrl: string): Promise<PublicConfig> {
  let res: globalThis.Response;
  try {
    res = await fetch(`${serverUrl}/api/v1/config`);
  } catch {
    throw new RpcError('offline');
  }
  if (!res.ok) throw new RpcError('bad_server');
  const c = (await res.json()) as PublicConfig;
  if (!c.oidcIssuer || !c.extensionClientId) throw new RpcError('bad_server');
  return c;
}

const redirectUri = () => chrome.runtime.getURL('callback.html');

async function sha256b64url(s: string) {
  return b64urlEncode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
}

/** Opens the identity provider's sign-in page in a tab (Authorization Code + PKCE). */
export async function signIn(): Promise<void> {
  const { config } = await getLocal('config');
  if (!config) throw new RpcError('no_server');
  const state = b64urlEncode(randomBytes(16));
  const verifier = b64urlEncode(randomBytes(32));
  await setSession({ pkce: { state, verifier, redirectUri: redirectUri() } });
  const url = new URL(`${config.oidcIssuer}/protocol/openid-connect/auth`);
  url.search = new URLSearchParams({
    client_id: config.extensionClientId,
    response_type: 'code',
    redirect_uri: redirectUri(),
    scope: 'openid email profile offline_access',
    state,
    code_challenge: await sha256b64url(verifier),
    code_challenge_method: 'S256',
  }).toString();
  await chrome.tabs.create({ url: url.toString() });
}

function parseJwtEmail(token: string): string {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.email === 'string' ? payload.email : '';
  } catch {
    return '';
  }
}

async function tokenRequest(params: Record<string, string>): Promise<Tokens> {
  const { config } = await getLocal('config');
  if (!config) throw new RpcError('no_server');
  let res: globalThis.Response;
  try {
    res = await fetch(`${config.oidcIssuer}/protocol/openid-connect/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: config.extensionClientId, ...params }),
    });
  } catch {
    throw new RpcError('offline');
  }
  // Server trouble or rate limiting is temporary: never treat it as an expired login.
  if (res.status >= 500 || res.status === 429) throw new RpcError('offline');
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string };
    throw new RpcError('session_expired', `${err.error ?? res.status}: ${err.error_description ?? ''}`);
  }
  const j = (await res.json()) as { access_token: string; refresh_token: string; expires_in: number };
  return { access: j.access_token, refresh: j.refresh_token, accessExp: Date.now() + (j.expires_in - 20) * 1000, email: parseJwtEmail(j.access_token) };
}

/** Completes sign-in from the callback page URL. */
export async function handleCallback(url: string): Promise<void> {
  const { pkce } = await getSession('pkce');
  const params = new URL(url).searchParams;
  if (!pkce || params.get('state') !== pkce.state) throw new RpcError('bad_state');
  const code = params.get('code');
  if (!code) throw new RpcError(params.get('error') ?? 'no_code');
  await removeSession('pkce');
  const tokens = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: pkce.redirectUri, code_verifier: pkce.verifier });
  await setLocal({ tokens });
}

let refreshing: Promise<Tokens> | null = null;

/** Access token for API calls; refreshes with the refresh token when needed. */
export async function getToken(opts?: { forceRefresh?: boolean }): Promise<string> {
  const { tokens } = await getLocal('tokens');
  if (!tokens) throw new RpcError('signed_out');
  if (!opts?.forceRefresh && tokens.accessExp > Date.now()) return tokens.access;
  refreshing ??= tokenRequest({ grant_type: 'refresh_token', refresh_token: tokens.refresh })
    .then(async (t) => {
      await setLocal({ tokens: t });
      return t;
    })
    .catch(async (e) => {
      if (e instanceof RpcError && e.code === 'session_expired') await removeLocal('tokens');
      throw e;
    })
    .finally(() => (refreshing = null));
  return (await refreshing).access;
}

export async function signOut(): Promise<void> {
  const { tokens, config } = await getLocal('tokens', 'config');
  await removeLocal('tokens', 'account', 'snapshot', 'recent', 'kept');
  await removeSession('vaultKey');
  if (tokens && config) {
    // Best effort: end the refresh token server-side.
    fetch(`${config.oidcIssuer}/protocol/openid-connect/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: config.extensionClientId, refresh_token: tokens.refresh }),
    }).catch(() => {});
  }
}
