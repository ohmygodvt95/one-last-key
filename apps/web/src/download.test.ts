import { describe, expect, it } from 'vitest';
import { today } from './download';

describe('today', () => {
  it('uses the local calendar date, not UTC', () => {
    expect(today(new Date(2026, 10, 26, 0, 30))).toBe('2026-11-26');
    expect(today(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});
