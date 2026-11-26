import { describe, expect, it } from 'vitest';
import { PASSWORD_HISTORY_MAX, withPasswordChange } from './history';
import { emptyLogin } from './items';

const NOW = new Date('2026-11-26T10:00:00Z');

describe('withPasswordChange', () => {
  it('keeps the previous password with the time it was set', () => {
    const before = { ...emptyLogin(), password: 'old', passwordUpdatedAt: '2026-01-01T00:00:00Z' };
    const after = withPasswordChange(before, { ...before, password: 'new' }, NOW);
    expect(after.history).toEqual([{ password: 'old', changedAt: '2026-01-01T00:00:00Z' }]);
    expect(after.passwordUpdatedAt).toBe(NOW.toISOString());
  });

  it('does nothing when the password is unchanged, and skips empty old passwords', () => {
    const before = { ...emptyLogin(), password: 'same' };
    expect(withPasswordChange(before, { ...before, name: 'renamed' }, NOW)).toEqual({ ...before, name: 'renamed' });
    const fresh = withPasswordChange(emptyLogin(), { ...emptyLogin(), password: 'first' }, NOW);
    expect(fresh.history ?? []).toEqual([]);
  });

  it('a new item with a password records when it was set', () => {
    const created = withPasswordChange(undefined, { ...emptyLogin(), password: 'first' }, NOW);
    expect(created.passwordUpdatedAt).toBe(NOW.toISOString());
    expect(created.history ?? []).toEqual([]);
    expect(withPasswordChange(undefined, emptyLogin(), NOW).passwordUpdatedAt).toBeNull();
  });

  it(`keeps at most ${PASSWORD_HISTORY_MAX}, newest first`, () => {
    let d = { ...emptyLogin(), password: 'p0' };
    for (let i = 1; i <= 15; i++) d = withPasswordChange(d, { ...d, password: `p${i}` }, NOW);
    expect(d.history).toHaveLength(PASSWORD_HISTORY_MAX);
    expect(d.history![0]!.password).toBe('p14');
    expect(d.history!.at(-1)!.password).toBe('p5');
  });
});
