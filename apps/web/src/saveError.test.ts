import { ApiError } from '@my-password/core';
import { describe, expect, it } from 'vitest';
import { dicts } from './i18n';
import { saveErrorText } from './saveError';

describe('saveErrorText', () => {
  const t = dicts.vi;
  it('explains the server limits instead of showing raw codes', () => {
    expect(saveErrorText(t, new ApiError(403, 'item_limit', null))).toBe(t.itemLimit);
    expect(saveErrorText(t, new ApiError(413, 'item_too_large', null))).toBe(t.itemTooLarge);
  });
  it('falls back to the generic message', () => {
    expect(saveErrorText(t, new Error('boom'))).toBe(`${t.saveFailed}: boom`);
  });
});
