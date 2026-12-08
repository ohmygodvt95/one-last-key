import {
  type Account,
  ApiError,
  type ApiClient,
  type KdfParams,
  VaultStore,
  DEFAULT_AUTO_LOCK_MINUTES,
  changeMasterPassword,
  createVault,
  deleteProof,
  getSettings,
  recoverVault,
  rotateRecoveryKey,
  saveAutoLockMinutes,
  unlockVault,
  vaultProofHash,
} from '@my-password/core';
import { writeSessionHint } from './boot/hint';
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type AuthLike = {
  /** Restores an existing OIDC session (silently); null when signed out. */
  restore(): Promise<{ email: string } | null>;
  /** viaGoogle: skip Keycloak's form and go straight to Google (when the server has it). */
  login(viaGoogle?: boolean): Promise<void>;
  logout(): Promise<void>;
  getToken(opts?: { forceRefresh?: boolean }): Promise<string>;
};

export type SessionState =
  | 'loading'
  | 'error'
  | 'signedOut'
  | 'notAllowed'
  | 'needsSetup'
  | 'showRecovery'
  | 'locked'
  | 'unlocked';

export type Session = {
  state: SessionState;
  account: Account | null;
  store: VaultStore | null;
  error: string | null;
  login(viaGoogle?: boolean): Promise<void>;
  setup(password: string): Promise<string>;
  confirmRecovery(): void;
  unlock(password: string): Promise<void>;
  recover(recoveryKey: string, newPassword: string): Promise<void>;
  lock(): void;
  signOut(): Promise<void>;
  /** Marks user activity (resets the auto-lock timer). */
  touch(): void;
  /** The identity session is gone: drop the vault and show sign-in. */
  expire(): void;
  /** Changes the master password; returns a new recovery key when rotateRecovery is set. */
  changePassword(oldPassword: string, newPassword: string, rotateRecovery: boolean): Promise<string | null>;
  deleteAccount(password: string): Promise<void>;
  /** Starts turning the recovery authenticator on (master password checked); returns what the QR code shows. */
  recoveryTotpStart(password: string): Promise<{ secret: string; uri: string }>;
  /** Turns it on with a code from the app, registering the proof that a device holds the vault key. */
  recoveryTotpConfirm(password: string, code: string): Promise<void>;
  recoveryTotpDisable(password: string): Promise<void>;
  setAutoLock(minutes: number): Promise<void>;
  retry(): void;
};

export const DEFAULT_IDLE_MS = DEFAULT_AUTO_LOCK_MINUTES * 60_000;

const Ctx = createContext<Session | null>(null);

type KdfOverrides = Partial<Omit<KdfParams, 'salt'>>;

export function SessionProvider(props: {
  auth: AuthLike;
  api: ApiClient;
  kdf?: KdfOverrides;
  idleMs?: number;
  children: ReactNode;
}) {
  const { auth, api, kdf } = props;
  const [settingsVersion, setSettingsVersion] = useState(0);
  const [state, setState] = useState<SessionState>('loading');
  const [account, setAccount] = useState<Account | null>(null);
  const [store, setStore] = useState<VaultStore | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const classify = useCallback((acct: Account) => {
    setAccount(acct);
    setState(acct.initialized ? 'locked' : 'needsSetup');
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const user = await auth.restore();
        if (cancelled) return;
        if (!user) return setState('signedOut');
        const acct = await api.getAccount();
        if (!cancelled) classify(acct);
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && e.code === 'email_not_allowed') return setState('notAllowed');
        if (e instanceof ApiError && e.status === 401) return setState('signedOut');
        setError(e instanceof Error ? e.message : String(e));
        setState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth, api, classify, attempt]);

  // Remember, for the next page load only, whether this browser is signed in (see boot/hint.ts).
  // Nothing is written while that is still unknown, so a slow or failed start keeps the old answer.
  useEffect(() => {
    if (state !== 'loading' && state !== 'error') writeSessionHint(state !== 'signedOut');
  }, [state]);

  const openStore = useCallback(
    async (acct: Account, vaultKey: Uint8Array, { sync = true } = {}) => {
      const s = new VaultStore(api, acct.id, vaultKey);
      if (sync) await s.sync();
      setStore(s);
      return s;
    },
    [api],
  );

  const expire = useCallback(() => {
    setStore(null);
    setAccount(null);
    setState('signedOut');
  }, []);

  /** Runs fn; an auth failure (session gone) signs out before rethrowing. */
  const guard = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T> => {
      try {
        return await fn();
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) expire();
        throw e;
      }
    },
    [expire],
  );

  const lock = useCallback(() => {
    setStore(null);
    setState((s) => (s === 'unlocked' || s === 'showRecovery' ? 'locked' : s));
  }, []);

  // The idle timeout follows the synced settings item unless a test overrides it.
  const idleMs = useMemo(
    () => props.idleMs ?? (store ? getSettings(store.items()).data.autoLockMinutes * 60_000 : DEFAULT_IDLE_MS),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.idleMs, store, settingsVersion],
  );
  useEffect(() => store?.subscribe(() => setSettingsVersion((v) => v + 1)), [store]);

  const touch = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(lock, idleMs);
  }, [idleMs, lock]);

  useEffect(() => {
    if (state !== 'unlocked') {
      if (timer.current) clearTimeout(timer.current);
      return;
    }
    touch();
    const onActivity = () => touch();
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('keydown', onActivity);
    return () => {
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [state, touch]);

  const value = useMemo<Session>(
    () => ({
      state,
      account,
      store,
      error,
      login: (viaGoogle) => auth.login(viaGoogle),
      setup: (password) =>
        guard(async () => {
          if (!account) throw new Error('no account');
          const { setup, vaultKey, recoveryKey } = await createVault(account.id, password, kdf);
          let acct: Account;
          try {
            acct = await api.setup(setup);
          } catch (e) {
            // A previous attempt committed but its response was lost: go to unlock.
            if (e instanceof ApiError && e.code === 'already_initialized') classify(await api.getAccount());
            throw e;
          }
          setAccount(acct);
          // A new vault is empty: no sync needed, so nothing can fail between
          // committing the setup and showing the recovery key.
          await openStore(acct, vaultKey, { sync: false });
          setState('showRecovery');
          return recoveryKey;
        }),
      confirmRecovery: () => setState('unlocked'),
      unlock: (password) =>
        guard(async () => {
          // Re-read the account: the master password may have changed elsewhere.
          const acct = await api.getAccount();
          setAccount(acct);
          const vaultKey = await unlockVault(acct, password);
          await openStore(acct, vaultKey);
          setState('unlocked');
        }),
      recover: (recoveryKey, newPassword) =>
        guard(async () => {
          const current = await api.getAccount();
          const { vaultKey, request } = await recoverVault(current, recoveryKey, newPassword, kdf);
          const acct = await api.changeKeys(request);
          setAccount(acct);
          await openStore(acct, vaultKey);
          setState('unlocked');
        }),
      lock,
      async signOut() {
        setStore(null);
        setAccount(null);
        writeSessionHint(false); // the redirect to Keycloak may unload the page before the state changes
        await auth.logout();
        setState('signedOut');
      },
      touch,
      expire,
      changePassword: (oldPassword, newPassword, rotateRecovery) =>
        guard(async () => {
          const current = await api.getAccount();
          const req = await changeMasterPassword(current, oldPassword, newPassword, kdf);
          let recoveryKey: string | null = null;
          if (rotateRecovery) {
            const r = await rotateRecoveryKey(current, await unlockVault(current, oldPassword));
            req.recoveryProtectedVaultKey = r.recoveryProtectedVaultKey;
            req.recoveryProofHash = r.recoveryProofHash;
            recoveryKey = r.recoveryKey;
          }
          setAccount(await api.changeKeys(req));
          return recoveryKey;
        }),
      deleteAccount: (password) =>
        guard(async () => {
          const current = await api.getAccount();
          await api.deleteAccount(await deleteProof(current, password));
          setStore(null);
          setAccount(null);
          writeSessionHint(false);
          await auth.logout();
          setState('signedOut');
        }),
      recoveryTotpStart: (password) =>
        guard(async () => {
          const current = await api.getAccount();
          return api.recoveryTotpSetup(await deleteProof(current, password));
        }),
      recoveryTotpConfirm: (password, code) =>
        guard(async () => {
          const current = await api.getAccount();
          const proof = await deleteProof(current, password);
          setAccount(await api.recoveryTotpConfirm(proof, code, await vaultProofHash(await unlockVault(current, password))));
        }),
      recoveryTotpDisable: (password) =>
        guard(async () => {
          const current = await api.getAccount();
          setAccount(await api.recoveryTotpDisable(await deleteProof(current, password)));
        }),
      setAutoLock: async (minutes) => {
        if (!store) throw new Error('locked');
        await guard(() => saveAutoLockMinutes(store, minutes));
      },
      retry: () => {
        setState('loading');
        setAttempt((n) => n + 1);
      },
    }),
    [state, account, store, error, auth, api, kdf, openStore, lock, touch, expire, guard, classify],
  );

  return <Ctx.Provider value={value}>{props.children}</Ctx.Provider>;
}

export function useSession(): Session {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession outside SessionProvider');
  return s;
}
