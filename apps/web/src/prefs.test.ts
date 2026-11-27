import { beforeEach, describe, expect, it } from 'vitest';
import { RECENT_MAX, getPref, recentIds, setPref, touchRecent } from './prefs';

beforeEach(() => localStorage.clear());

describe('prefs', () => {
  it('defaults, remembers a choice, ignores junk', () => {
    expect(getPref('density')).toBe('comfortable');
    expect(getPref('sort')).toBe('name');
    setPref('density', 'compact');
    expect(getPref('density')).toBe('compact');
    expect(localStorage.getItem('olk.density')).toBe('compact');
    localStorage.setItem('olk.sort', 'sideways');
    expect(getPref('sort')).toBe('name');
  });

  it('recent items: newest first, no duplicates, capped, ids only', () => {
    for (let i = 0; i < RECENT_MAX + 3; i++) touchRecent(`id-${i}`);
    touchRecent('id-5');
    const r = recentIds();
    expect(r).toHaveLength(RECENT_MAX);
    expect(r[0]).toBe('id-5');
    expect(new Set(r).size).toBe(r.length);
    localStorage.setItem('olk.recent', '{"not":"a list"}');
    expect(recentIds()).toEqual([]);
  });
});
