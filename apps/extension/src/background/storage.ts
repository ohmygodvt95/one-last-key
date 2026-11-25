import type { Account, RemoteItem } from '@my-password/core';

export type PublicConfig = { oidcIssuer: string; extensionClientId: string; webUrl: string };
export type Tokens = { access: string; accessExp: number; refresh: string; email: string };

/** Persistent (disk): only ciphertext, wrapped keys and the refresh token. */
export type LocalState = {
  serverUrl?: string;
  config?: PublicConfig;
  tokens?: Tokens;
  account?: Account;
  snapshot?: { revision: number; rows: RemoteItem[] };
};

/** In memory, cleared when the browser closes; content scripts cannot read it. */
export type SessionState = {
  vaultKey?: string;
  lastActivity?: number;
  pkce?: { state: string; verifier: string; redirectUri: string };
  lastWebTab?: { id: number; url: string };
};

export async function getLocal<K extends keyof LocalState>(...keys: K[]): Promise<Pick<LocalState, K>> {
  return (await chrome.storage.local.get(keys)) as Pick<LocalState, K>;
}
export const setLocal = (v: Partial<LocalState>) => chrome.storage.local.set(v);
export const removeLocal = (...keys: (keyof LocalState)[]) => chrome.storage.local.remove(keys);

export async function getSession<K extends keyof SessionState>(...keys: K[]): Promise<Pick<SessionState, K>> {
  return (await chrome.storage.session.get(keys)) as Pick<SessionState, K>;
}
export const setSession = (v: Partial<SessionState>) => chrome.storage.session.set(v);
export const removeSession = (...keys: (keyof SessionState)[]) => chrome.storage.session.remove(keys);
