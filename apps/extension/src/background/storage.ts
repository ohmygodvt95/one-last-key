import type { Account, RemoteItem } from '@my-password/core';

export type PublicConfig = { oidcIssuer: string; extensionClientId: string; webUrl: string };
export type Tokens = { access: string; accessExp: number; refresh: string; email: string };

/** Persistent (disk): ciphertext, wrapped keys and the refresh token; the vault key itself only as `kept`. */
export type LocalState = {
  serverUrl?: string;
  config?: PublicConfig;
  tokens?: Tokens;
  account?: Account;
  snapshot?: { revision: number; rows: RemoteItem[] };
  /** SHA-256(accountId:domain) of never-save sites, so they stay quiet while the vault is locked. */
  neverSaveHashes?: string[];
  /** Ids of the logins used last on this device, newest first (ids only, no vault content). */
  recent?: string[];
  /** After how many idle minutes this device locks the vault (see `LOCK_CHOICES` in vault.ts). */
  lockMinutes?: number;
  /** The vault key, kept across browser restarts. Only present while unlocked with a timeout of a day or more. */
  kept?: { vaultKey: string; lastActivity: number };
};

/** In memory, cleared when the browser closes; content scripts cannot read it. */
export type SessionState = {
  vaultKey?: string;
  lastActivity?: number;
  lastSync?: number;
  pkce?: { state: string; verifier: string; redirectUri: string };
  lastWebTab?: { id: number; url: string };
  /** URL of each frame that runs our content script, from the browser (sender.url). */
  frames?: Record<string, string>;
  /** The menu a content script opened, per tab; the frame must present its token. */
  /** Keyed "<tabId>:menu" or "<tabId>:bar". */
  /** `uiFrameId`/`uiDocumentId`: the extension iframe that presented the token (where forwarded keys go). */
  menus?: Record<string, { token: string; frameId: number; documentId?: string; mode: 'fill' | 'signup' | 'save' | 'profile' | 'otp' | 'card'; generate?: boolean; until: number; uiFrameId?: number; uiDocumentId?: string }>;
  /** Credentials a page just submitted, waiting for the user to save them (max 5 minutes). */
  /** Keyed "<tabId>:<eTLD+1>". */
  pendingSave?: Record<string, { url: string; username: string; password: string; until: number; shown?: number }>;
  /** The login last filled in each tab (for step-2 captures without a username). */
  lastFilled?: Record<string, { domain: string; id: string; until: number }>;
  /** Username filled on step 1 of a multi-step login; the password follows on step 2. */
  pendingFill?: Record<string, { domain: string; id: string; until: number }>;
  /** A 2FA key read from a QR code or typed in the popup, until it is saved (max 10 minutes). */
  pendingTotp?: { uri: string; until: number };
  /** The popup asked the page in this tab to let the person drag a box around a QR code (max 2 minutes). */
  areaPick?: { tabId: number; until: number };
  /** What that box held, for the popup that opens next (max 2 minutes). */
  scanOutcome?: { outcome: import('../shared/messages').ScanOutcome; until: number };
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
