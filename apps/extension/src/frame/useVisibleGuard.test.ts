import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MENU_MIN_HEIGHT } from '../content/place';
import { VISIBLE_FOR_MS, armingTimer, showsEnough } from './useVisibleGuard';

describe('showsEnough', () => {
  it('accepts a frame that shows all of its content', () => {
    expect(showsEnough({ viewportHeight: 244, contentHeight: 244 })).toBe(true);
    expect(showsEnough({ viewportHeight: 300, contentHeight: 244 })).toBe(true);
    expect(showsEnough({ viewportHeight: 64, contentHeight: 64 })).toBe(true); // small content, all of it
  });
  it('accepts content that outgrew the frame for a moment, or a menu shortened to a small window', () => {
    expect(showsEnough({ viewportHeight: 244, contentHeight: 245 })).toBe(true);
    expect(showsEnough({ viewportHeight: 244, contentHeight: 300 })).toBe(true);
    expect(showsEnough({ viewportHeight: MENU_MIN_HEIGHT, contentHeight: 380 })).toBe(true);
  });
  it('rejects a frame cropped to less than the smallest menu', () => {
    expect(showsEnough({ viewportHeight: MENU_MIN_HEIGHT - 1, contentHeight: 244 })).toBe(false);
    expect(showsEnough({ viewportHeight: 40, contentHeight: 244 })).toBe(false);
    expect(showsEnough({ viewportHeight: 0, contentHeight: 244 })).toBe(false);
    expect(showsEnough({ viewportHeight: 63, contentHeight: 64 })).toBe(false);
  });
});

describe('armingTimer', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const setup = () => {
    const changes: boolean[] = [];
    return { changes, guard: armingTimer((armed) => changes.push(armed)) };
  };

  it('arms only after the full time', () => {
    const { changes, guard } = setup();
    guard.set(true);
    vi.advanceTimersByTime(VISIBLE_FOR_MS - 1);
    expect(changes).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(changes).toEqual([true]);
  });

  it('starts the wait again after any interruption: the time must be continuous', () => {
    const { changes, guard } = setup();
    guard.set(true);
    vi.advanceTimersByTime(VISIBLE_FOR_MS - 1);
    guard.set(false);
    guard.set(true);
    vi.advanceTimersByTime(VISIBLE_FOR_MS - 1);
    expect(changes).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(changes).toEqual([true]);
  });

  it('a repeated "visible" while waiting does not shorten the wait', () => {
    const { changes, guard } = setup();
    guard.set(true);
    vi.advanceTimersByTime(300);
    guard.set(true);
    vi.advanceTimersByTime(VISIBLE_FOR_MS - 1);
    expect(changes).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(changes).toEqual([true]);
  });

  it('disarms at once, and never stays armed through a not-visible report', () => {
    const { changes, guard } = setup();
    guard.set(true);
    vi.advanceTimersByTime(VISIBLE_FOR_MS);
    guard.set(false);
    expect(changes).toEqual([true, false]);
    vi.advanceTimersByTime(10_000);
    expect(changes).toEqual([true, false]); // no arming by itself
    guard.set(true);
    vi.advanceTimersByTime(VISIBLE_FOR_MS - 1);
    expect(changes).toEqual([true, false]);
    vi.advanceTimersByTime(1);
    expect(changes).toEqual([true, false, true]);
  });

  it('once armed, a repeated "visible" changes nothing; "not visible" while unarmed reports nothing', () => {
    const { changes, guard } = setup();
    guard.set(false);
    expect(changes).toEqual([]);
    guard.set(true);
    vi.advanceTimersByTime(VISIBLE_FOR_MS);
    guard.set(true);
    vi.advanceTimersByTime(10_000);
    expect(changes).toEqual([true]);
  });

  it('stop cancels a pending arming', () => {
    const { changes, guard } = setup();
    guard.set(true);
    guard.stop();
    vi.advanceTimersByTime(10_000);
    expect(changes).toEqual([]);
  });
});
