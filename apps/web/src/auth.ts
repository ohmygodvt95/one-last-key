import { InMemoryWebStorage, UserManager, WebStorageStateStore } from 'oidc-client-ts';
import { type RuntimeConfig, signinArgs } from './config';
import type { AuthLike } from './session';

const origin = window.location.origin;

export let userManager: UserManager;
let googleLogin = false;

// Tokens live only in memory; a reload restores the session silently from Keycloak.
export function initAuth(config: RuntimeConfig) {
  googleLogin = config.googleLogin;
  userManager = new UserManager({
  authority: config.oidcAuthority,
  client_id: config.oidcClientId,
  redirect_uri: `${origin}/callback`,
  silent_redirect_uri: `${origin}/silent`,
  post_logout_redirect_uri: `${origin}/`,
  response_type: 'code',
  scope: 'openid email profile',
  userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
  // Sign-in state (PKCE verifier, nonce) only needs to survive the redirect in this tab.
  stateStore: new WebStorageStateStore({ store: window.sessionStorage }),
  automaticSilentRenew: true,
  });
  return userManager;
}

let restoring: Promise<{ email: string } | null> | null = null;

async function restoreOnce(): Promise<{ email: string } | null> {
  if (window.location.pathname === '/callback') {
    try {
      const user = await userManager.signinRedirectCallback();
      return { email: String(user.profile.email ?? '') };
    } catch {
      return null; // cancelled or stale callback → show sign-in again
    } finally {
      window.history.replaceState(null, '', '/');
    }
  }
  try {
    const user = await userManager.signinSilent();
    return user ? { email: String(user.profile.email ?? '') } : null;
  } catch {
    return null; // login_required or Keycloak unreachable → show sign-in
  }
}

export const auth: AuthLike = {
  // Single-flight: React StrictMode runs effects twice, and a code callback can only be redeemed once.
  restore: () => (restoring ??= restoreOnce().finally(() => (restoring = null))),
  login: (viaGoogle) => userManager.signinRedirect(signinArgs(googleLogin && viaGoogle === true)),
  async logout() {
    await userManager.signoutRedirect().catch(() => userManager.removeUser());
  },
  async getToken(opts) {
    let user = await userManager.getUser();
    if (opts?.forceRefresh || !user || user.expired) user = await userManager.signinSilent();
    if (!user) throw new Error('not signed in');
    return user.access_token;
  },
};
