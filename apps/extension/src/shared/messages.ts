// Messages between extension pages / content scripts and the service worker.

export type Status = 'noServer' | 'signedOut' | 'needsSetup' | 'locked' | 'unlocked';

/** Idle timeouts a person can pick for this device, in minutes: 15 min, 1 h, 4 h, 1 day, 7 days, 30 days. */
export const LOCK_CHOICES = [15, 60, 240, 1440, 10_080, 43_200] as const;
export const DEFAULT_LOCK_MINUTES = 43_200;
/** From this timeout on the vault key is also kept on disk, so closing the browser does not lock the vault. */
export const KEEP_FROM_MINUTES = 1440;

export type StateInfo = {
  status: Status;
  serverUrl: string | null;
  webUrl: string | null;
  email: string | null;
  offline: boolean;
  /** After how many idle minutes this device locks the vault. */
  lockMinutes: number;
  /** The recovery authenticator is on: this device, while unlocked, can set a new master password with a code. */
  recoveryTotp: boolean;
};

/** What a list row needs of a payment card. The number and the security code are fetched on demand (`revealCard`). */
export type CardSummary = { brand: string; last4: string; cardholder: string; expiry: string; hasCvv: boolean };

/** A row of the popup list: a login, or a payment card (then `card` is set and the login fields are empty). */
export type ItemSummary = {
  id: string;
  kind: 'login' | 'card';
  card?: CardSummary;
  name: string;
  username: string;
  url: string;
  categoryId: string | null;
  favorite: boolean;
  insecure: boolean;
  hasTotp: boolean;
};

export type PopupRequest =
  | { type: 'state' }
  | { type: 'setServer'; url: string }
  | { type: 'signIn' }
  | { type: 'signOut' }
  | { type: 'unlock'; password: string }
  | { type: 'lock' }
  | { type: 'setLockMinutes'; minutes: number }
  | { type: 'resetMasterPassword'; code: string; password: string }
  | { type: 'sync' }
  | { type: 'list' }
  | { type: 'reveal'; id: string }
  | { type: 'getLogin'; id: string }
  | { type: 'saveLogin'; login: LoginForm }
  | { type: 'generate' }
  | { type: 'generatorOptions' }
  | { type: 'revealCard'; id: string }
  /** `peek`: only showing the code (countdown), which does not count as using the login. */
  | { type: 'totp'; id: string; peek?: boolean }
  | { type: 'fillTab'; id: string }
  | { type: 'setGeneratorOptions'; options: unknown }
  | { type: 'fillGenerated'; password: string }
  /** A secret was copied: clear the clipboard in 30 s even if the popup is closed by then. */
  | { type: 'clipboardCopied' }
  /** The popup cleared the clipboard itself, or it no longer holds a secret. */
  | { type: 'clipboardSettled' }
  | { type: 'authCallback'; url: string }
  /** Add a 2FA code: read a QR code on the open page, all of it or a box the person drags (the popup closes for that). */
  | { type: 'scanPage' }
  | { type: 'scanArea' }
  /** What the last box pick found, once, for the popup that opens after it. */
  | { type: 'scanOutcome' }
  | { type: 'checkTotpKey'; key: string }
  | { type: 'saveTotp'; target: TotpTarget };

/** A login that can take the scanned 2FA key. */
export type TotpTargetOption = { id: string; name: string; username: string; url: string; hasTotp: boolean };
/**
 * A 2FA key read from a QR code or typed, waiting in the service worker to be saved. The popup gets
 * only who issued it, for which account, and where it could go: never the key itself.
 */
export type TotpDraft = { issuer: string; account: string; pageUrl: string | null; targets: TotpTargetOption[]; suggested: string | null };
/** Where to save it: an existing login, or a new one. */
export type TotpTarget = { id: string } | { name: string; url: string; username: string };
/** After a box pick: the draft, or the error code of why nothing could be read. */
export type ScanOutcome = { draft: TotpDraft } | { error: string };

/** The fields the popup can add or edit. */
export type LoginForm = { id: string | null; name: string; url: string; username: string; password: string };

export type ListResult = {
  pageUrl: string | null;
  current: ItemSummary[];
  all: ItemSummary[];
  categories: { id: string; name: string }[];
  /** Ids of the items used last on this device, newest first. */
  recent: string[];
};

export type Response<T = unknown> = { ok: true; data: T } | { ok: false; code: string; message: string };

export class RpcError extends Error {
  constructor(public code: string, message = code) {
    super(message);
  }
}

/** Sent by the service worker to every extension page when the vault unlocks, locks or changes. */
export const VAULT_CHANGED = 'bg:vaultChanged';

/** Sends a message to the service worker and unwraps the response. */
export async function rpc<T>(msg: object): Promise<T> {
  const res = (await chrome.runtime.sendMessage(msg)) as Response<T> | undefined;
  if (!res) throw new RpcError('no_response');
  if (!res.ok) throw new RpcError(res.code, res.message);
  return res.data;
}
