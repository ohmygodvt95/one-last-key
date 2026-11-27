import { ApiClient, type LoginData, VaultStore, generateKey, getSettings, saveBreachCheckEnabled } from '@my-password/core';
import { FakeServer } from '@my-password/core/testing';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BREACH_AUTO_DELAY_MS, useBreachCheck } from './useHealth';

const login = (name: string, password: string): LoginData => ({ kind: 'login', name, urls: [], username: 'u', password, notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null });
const newStore = () => new VaultStore(new ApiClient('http://api.test', async () => 'tok', new FakeServer().fetch), 'u1', generateKey());

/** The hook as the vault screen uses it: re-rendered with fresh items whenever the store changes. */
function mount(store: VaultStore, count: (pw: string) => Promise<number>) {
  let snap = store.items();
  const subscribe = (fn: () => void) =>
    store.subscribe(() => {
      snap = store.items();
      fn();
    });
  return renderHook(() => useBreachCheck(store, useSyncExternalStore(subscribe, () => snap), count));
}
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe('useBreachCheck', () => {
  it('checks by itself a moment after unlock, stores the result in the encrypted settings item, and nothing in browser storage', async () => {
    const store = newStore();
    await store.save(null, login('Weak', 'abc123'));
    await store.save(null, login('Strong', 'Correct-Horse-9-Battery'));
    const count = vi.fn(async (pw: string) => (pw === 'abc123' ? 4526 : 0));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = mount(store, count);
    expect(result.current).toMatchObject({ enabled: true, checkedAt: null });
    expect(count).not.toHaveBeenCalled(); // not in the same breath as unlocking
    await tick(BREACH_AUTO_DELAY_MS + 50);
    await waitFor(() => expect(result.current.hits.size).toBe(1));
    const weak = store.items().find((i) => (i.data as LoginData).name === 'Weak')!;
    expect(result.current.hits.get(weak.id)).toBe(4526);
    expect(getSettings(store.items()).data.breach).toMatchObject({ hits: { [weak.id]: 4526 } });
    expect(localStorage.length + sessionStorage.length).toBe(0);
    expect(count).toHaveBeenCalledTimes(2);

    // Nothing changed: no further requests however long the vault stays open today.
    await tick(60 * 60_000);
    expect(count).toHaveBeenCalledTimes(2);
  });

  it('re-checks only a login that changed, and forgets a hit once its password is replaced', async () => {
    const store = newStore();
    const weak = await store.save(null, login('Weak', 'abc123'));
    await store.save(null, login('Other', 'Another-Long-Password-1'));
    const count = vi.fn(async (pw: string) => (pw === 'abc123' ? 9 : 0));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = mount(store, count);
    await tick(BREACH_AUTO_DELAY_MS + 50);
    await waitFor(() => expect(result.current.hits.size).toBe(1));
    count.mockClear();

    await act(async () => void (await store.save(weak.id, login('Weak', 'Brand-New-Long-Password-2'))));
    expect(result.current.hits.size).toBe(0); // the old hit does not describe the new password
    await tick(BREACH_AUTO_DELAY_MS + 50);
    await waitFor(() => expect(count).toHaveBeenCalledTimes(1));
    expect(count).toHaveBeenCalledWith('Brand-New-Long-Password-2');
    await waitFor(() => expect(getSettings(store.items()).data.breach?.hits).toEqual({}));
  });

  it('switched off: never asks on its own; a manual run works and keeps its result in memory only', async () => {
    const store = newStore();
    const weak = await store.save(null, login('Weak', 'abc123'));
    await saveBreachCheckEnabled(store, false);
    const count = vi.fn(async () => 3);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = mount(store, count);
    await tick(60_000);
    expect(count).not.toHaveBeenCalled();
    expect(result.current.enabled).toBe(false);

    act(() => result.current.checkNow());
    await waitFor(() => expect(result.current.hits.get(weak.id)).toBe(3));
    expect(getSettings(store.items()).data.breach).toBeUndefined();
  });

  it('a failed automatic run is silent and is not retried in a loop; a failed manual run says so', async () => {
    const store = newStore();
    await store.save(null, login('A', 'abc123'));
    const count = vi.fn(async () => Promise.reject(new Error('offline')));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = mount(store, count);
    await tick(BREACH_AUTO_DELAY_MS + 50);
    await waitFor(() => expect(count).toHaveBeenCalledTimes(1));
    await act(async () => void (await store.save(null, login('B', 'another-one-123'))));
    await tick(BREACH_AUTO_DELAY_MS * 5);
    expect(count).toHaveBeenCalledTimes(1);
    expect(result.current.failed).toBe(false);

    act(() => result.current.checkNow());
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.progress).toBeNull();
  });

  it('stops asking when the vault is locked mid-run and writes nothing afterwards', async () => {
    const store = newStore();
    await store.save(null, login('A', 'pw-a-123456'));
    await store.save(null, login('B', 'pw-b-123456'));
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const count = vi.fn(async () => {
      await gate;
      return 5;
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { unmount } = mount(store, count);
    await tick(BREACH_AUTO_DELAY_MS + 50);
    await waitFor(() => expect(count).toHaveBeenCalledTimes(1));
    unmount();
    release();
    await tick(100);
    expect(count).toHaveBeenCalledTimes(1);
    expect(getSettings(store.items()).data.breach).toBeUndefined();
  });
});
