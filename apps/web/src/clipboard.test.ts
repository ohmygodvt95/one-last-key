import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLEAR_AFTER_MS, copySecret } from './clipboard';

function fakeClipboard(initial = '') {
  let value = initial;
  const cb = { writeText: vi.fn(async (v: string) => void (value = v)), readText: vi.fn(async () => value) };
  Object.defineProperty(navigator, 'clipboard', { value: cb, configurable: true });
  return { cb, get: () => value, set: (v: string) => (value = v) };
}

afterEach(() => vi.useRealTimers());

describe('copySecret', () => {
  it('clears the clipboard after 30 seconds if unchanged', async () => {
    vi.useFakeTimers();
    const c = fakeClipboard();
    await copySecret('s3cret');
    expect(c.get()).toBe('s3cret');
    expect(CLEAR_AFTER_MS).toBe(30_000);
    await vi.advanceTimersByTimeAsync(29_999);
    expect(c.get()).toBe('s3cret');
    await vi.advanceTimersByTimeAsync(1);
    expect(c.get()).toBe('');
  });

  it('leaves the clipboard alone if the user copied something else', async () => {
    vi.useFakeTimers();
    const c = fakeClipboard();
    await copySecret('s3cret');
    c.set('other');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(c.get()).toBe('other');
  });
});
