import { act, renderHook, waitFor } from '@testing-library/react';
import { ApiClient, WrongPasswordError } from '@my-password/core';
import { FakeServer } from '@my-password/core/testing';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SESSION_HINT_KEY } from './boot/hint';
import { type AuthLike, SessionProvider, useSession } from './session';

const FAST = { memoryKiB: 1024, iterations: 1, parallelism: 1 };

function harness(opts: { signedIn?: boolean; srv?: FakeServer; forbid?: boolean; idleMs?: number; failSync?: boolean; tokenDead?: () => boolean } = {}) {
  const srv = opts.srv ?? new FakeServer();
  let signedIn = opts.signedIn ?? true;
  const auth: AuthLike = {
    restore: async () => (signedIn ? { email: 'tok@x.com' } : null),
    login: vi.fn(async () => {}),
    logout: vi.fn(async () => {
      signedIn = false;
    }),
    getToken: async () => {
      if (opts.tokenDead?.()) throw new Error('Refresh token expired');
      return 'tok';
    },
  };
  const fetchImpl: typeof fetch = opts.forbid
    ? async () => new Response(JSON.stringify({ error: 'email_not_allowed' }), { status: 403 })
    : opts.failSync
      ? async (input, init) => {
          if (String(input).includes('/sync')) throw new TypeError('fetch failed');
          return srv.fetch(input, init);
        }
      : srv.fetch;
  const api = new ApiClient('http://api.test', auth.getToken, fetchImpl);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SessionProvider auth={auth} api={api} kdf={FAST} idleMs={opts.idleMs}>
      {children}
    </SessionProvider>
  );
  return { srv, auth, ...renderHook(() => useSession(), { wrapper }) };
}

afterEach(() => vi.useRealTimers());

describe('session', () => {
  it('keeps the "this browser has a session" hint in step with what it learns', async () => {
    // A stale hint (the identity session ended since the last visit) is cleared once that is known…
    localStorage.setItem(SESSION_HINT_KEY, '1');
    const out = harness({ signedIn: false });
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBe('1'); // …but not while still loading
    await waitFor(() => expect(out.result.current.state).toBe('signedOut'));
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
    out.unmount();

    // …a missing one is set as soon as the session is restored, and signing out removes it before leaving.
    const { result, auth } = harness();
    await waitFor(() => expect(result.current.state).toBe('needsSetup'));
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBe('1'); // the flag alone: no email, no token
    (auth.logout as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => {
      expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
    });
    await act(async () => {
      await result.current.signOut();
    });
    expect(auth.logout).toHaveBeenCalled();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it('signedOut when there is no OIDC session', async () => {
    const { result } = harness({ signedIn: false });
    await waitFor(() => expect(result.current.state).toBe('signedOut'));
  });

  it('state needsSetup when account not initialized', async () => {
    const { result } = harness();
    await waitFor(() => expect(result.current.state).toBe('needsSetup'));
  });

  it('403 email_not_allowed → notAllowed', async () => {
    const { result } = harness({ forbid: true });
    await waitFor(() => expect(result.current.state).toBe('notAllowed'));
  });

  it('setup shows recovery key then unlocked', async () => {
    const { result } = harness();
    await waitFor(() => expect(result.current.state).toBe('needsSetup'));
    let key = '';
    await act(async () => {
      key = await result.current.setup('correct horse 1');
    });
    expect(key).toMatch(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/);
    expect(result.current.state).toBe('showRecovery');
    act(() => result.current.confirmRecovery());
    expect(result.current.state).toBe('unlocked');
    expect(result.current.store).not.toBeNull();
  });

  it('unlock wrong password shows error and stays locked', async () => {
    const srv = new FakeServer();
    const first = harness({ srv });
    await waitFor(() => expect(first.result.current.state).toBe('needsSetup'));
    await act(async () => {
      await first.result.current.setup('correct horse 1');
    });
    first.unmount();

    const { result } = harness({ srv });
    await waitFor(() => expect(result.current.state).toBe('locked'));
    await act(async () => {
      await expect(result.current.unlock('wrong')).rejects.toBeInstanceOf(WrongPasswordError);
    });
    expect(result.current.state).toBe('locked');
    await act(async () => {
      await result.current.unlock('correct horse 1');
    });
    expect(result.current.state).toBe('unlocked');
  });

  it('recover with recovery key sets new password', async () => {
    const srv = new FakeServer();
    const first = harness({ srv });
    await waitFor(() => expect(first.result.current.state).toBe('needsSetup'));
    let key = '';
    await act(async () => {
      key = await first.result.current.setup('correct horse 1');
    });
    first.unmount();

    const second = harness({ srv });
    await waitFor(() => expect(second.result.current.state).toBe('locked'));
    await act(async () => {
      await second.result.current.recover(key, 'brand new pass 2');
    });
    expect(second.result.current.state).toBe('unlocked');
    second.unmount();

    const third = harness({ srv });
    await waitFor(() => expect(third.result.current.state).toBe('locked'));
    await act(async () => {
      await third.result.current.unlock('brand new pass 2');
    });
    expect(third.result.current.state).toBe('unlocked');
  });

  it('setup still shows the recovery key when the first sync fails', async () => {
    const { result } = harness({ failSync: true });
    await waitFor(() => expect(result.current.state).toBe('needsSetup'));
    let key = '';
    await act(async () => {
      key = await result.current.setup('correct horse 1');
    });
    expect(key).toMatch(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/);
    expect(result.current.state).toBe('showRecovery');
  });

  it('expired identity session on unlock → signedOut', async () => {
    let dead = false;
    const srv = new FakeServer();
    const first = harness({ srv });
    await waitFor(() => expect(first.result.current.state).toBe('needsSetup'));
    await act(async () => {
      await first.result.current.setup('correct horse 1');
    });
    first.unmount();
    const { result } = harness({ srv, tokenDead: () => dead });
    await waitFor(() => expect(result.current.state).toBe('locked'));
    dead = true;
    await act(async () => {
      await result.current.unlock('correct horse 1').catch(() => {});
    });
    expect(result.current.state).toBe('signedOut');
  });

  it('expire() from the vault drops the store and signs out', async () => {
    const { result } = harness();
    await waitFor(() => expect(result.current.state).toBe('needsSetup'));
    await act(async () => {
      await result.current.setup('correct horse 1');
    });
    act(() => result.current.confirmRecovery());
    act(() => result.current.expire());
    expect(result.current.state).toBe('signedOut');
    expect(result.current.store).toBeNull();
  });

  it('auto-lock after 15 minutes idle', async () => {
    const { result } = harness();
    await waitFor(() => expect(result.current.state).toBe('needsSetup'));
    await act(async () => {
      await result.current.setup('correct horse 1');
    });
    act(() => result.current.confirmRecovery());
    vi.useFakeTimers();
    act(() => result.current.touch());
    act(() => vi.advanceTimersByTime(14 * 60_000));
    window.dispatchEvent(new KeyboardEvent('keydown'));
    act(() => vi.advanceTimersByTime(14 * 60_000));
    expect(result.current.state).toBe('unlocked');
    act(() => vi.advanceTimersByTime(60_001));
    expect(result.current.state).toBe('locked');
    expect(result.current.store).toBeNull();
  });

  it('change master password (with a new recovery key) then unlock with the new one', async () => {
    const srv = new FakeServer();
    const first = harness({ srv });
    await waitFor(() => expect(first.result.current.state).toBe('needsSetup'));
    let oldKey = '';
    await act(async () => {
      oldKey = await first.result.current.setup('correct horse 1');
    });
    act(() => first.result.current.confirmRecovery());
    await act(async () => {
      await expect(first.result.current.changePassword('wrong', 'brand new pass 2', false)).rejects.toBeInstanceOf(WrongPasswordError);
    });
    let newKey: string | null = null;
    await act(async () => {
      newKey = await first.result.current.changePassword('correct horse 1', 'brand new pass 2', true);
    });
    expect(newKey).toMatch(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/);
    expect(newKey).not.toBe(oldKey);
    first.unmount();

    const second = harness({ srv });
    await waitFor(() => expect(second.result.current.state).toBe('locked'));
    await act(async () => {
      await expect(second.result.current.unlock('correct horse 1')).rejects.toBeInstanceOf(WrongPasswordError);
    });
    await act(async () => {
      await second.result.current.recover(newKey!, 'third password 3');
    });
    expect(second.result.current.state).toBe('unlocked');
  });

  it('recovery authenticator: needs the master password, turns on with a right code, registers the vault proof, turns off', async () => {
    const { result, srv } = harness();
    await waitFor(() => expect(result.current.state).toBe('needsSetup'));
    await act(async () => {
      await result.current.setup('correct horse 1');
    });
    act(() => result.current.confirmRecovery());
    await act(async () => {
      await expect(result.current.recoveryTotpStart('nope')).rejects.toBeInstanceOf(WrongPasswordError);
    });
    let started: { secret: string; uri: string } | null = null;
    await act(async () => {
      started = await result.current.recoveryTotpStart('correct horse 1');
    });
    expect(started!.uri).toMatch(/^otpauth:\/\/totp\//);
    await act(async () => {
      await expect(result.current.recoveryTotpConfirm('correct horse 1', '000000')).rejects.toMatchObject({ code: 'invalid_code' });
    });
    expect(result.current.account?.recoveryTotp).toBe(false);
    await act(async () => {
      await result.current.recoveryTotpConfirm('correct horse 1', srv.totpCode);
    });
    expect(result.current.account?.recoveryTotp).toBe(true);
    const { unlockVault, vaultProofHash } = await import('@my-password/core');
    const vaultKey = await unlockVault(result.current.account!, 'correct horse 1');
    expect(srv.user('tok').vaultProofHash).toBe(await vaultProofHash(vaultKey));
    await act(async () => {
      await expect(result.current.recoveryTotpDisable('nope')).rejects.toBeInstanceOf(WrongPasswordError);
    });
    await act(async () => {
      await result.current.recoveryTotpDisable('correct horse 1');
    });
    expect(result.current.account?.recoveryTotp).toBe(false);
  });

  it('delete account needs the master password and signs out', async () => {
    const { result, auth, srv } = harness();
    await waitFor(() => expect(result.current.state).toBe('needsSetup'));
    await act(async () => {
      await result.current.setup('correct horse 1');
    });
    act(() => result.current.confirmRecovery());
    await act(async () => {
      await expect(result.current.deleteAccount('nope')).rejects.toBeInstanceOf(WrongPasswordError);
    });
    await act(async () => {
      await result.current.deleteAccount('correct horse 1');
    });
    expect(auth.logout).toHaveBeenCalled();
    expect(result.current.state).toBe('signedOut');
    expect(srv.user('tok').account.initialized).toBe(false);
  });

  it('autoLockMinutes from settings drives the idle timer', async () => {
    const { result } = harness();
    await waitFor(() => expect(result.current.state).toBe('needsSetup'));
    await act(async () => {
      await result.current.setup('correct horse 1');
    });
    act(() => result.current.confirmRecovery());
    await act(async () => {
      await result.current.setAutoLock(1);
    });
    vi.useFakeTimers();
    act(() => result.current.touch());
    act(() => vi.advanceTimersByTime(59_000));
    expect(result.current.state).toBe('unlocked');
    act(() => vi.advanceTimersByTime(2_000));
    expect(result.current.state).toBe('locked');
  });

  it('signOut clears session', async () => {
    const { result, auth } = harness();
    await waitFor(() => expect(result.current.state).toBe('needsSetup'));
    await act(async () => {
      await result.current.signOut();
    });
    expect(auth.logout).toHaveBeenCalled();
    expect(result.current.state).toBe('signedOut');
  });
});
