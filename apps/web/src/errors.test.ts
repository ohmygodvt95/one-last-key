import { ApiError } from '@my-password/core';
import { describe, expect, it } from 'vitest';
import { friendlyError } from './errors';
import { dicts } from './i18n';

describe('friendlyError', () => {
  const t = dicts.vi;
  const cases: [unknown, string][] = [
    [new ApiError(403, 'item_limit', null), t.itemLimit],
    [new ApiError(413, 'item_too_large', null), t.itemTooLarge],
    [new ApiError(404, 'not_found', null), t.errNotFound],
    [new ApiError(429, 'rate_limited', null), t.errRateLimited],
    [new ApiError(403, 'forbidden', null), t.errForbidden],
    [new ApiError(502, 'bad_gateway', null), t.errServer],
    [new ApiError(400, 'weird_new_code', null), t.errUnknown],
    [new TypeError('Failed to fetch'), t.errOffline],
    [new Error('NetworkError when attempting to fetch resource.'), t.errOffline],
    [new Error('boom'), t.errUnknown],
    ['a string', t.errUnknown],
  ];
  it.each(cases)('%s', (err, text) => {
    expect(friendlyError(t, err)).toBe(text);
  });

  it('never shows a status or a server code, in either language', () => {
    for (const d of [dicts.vi, dicts.en]) {
      for (const [err] of cases) {
        const text = friendlyError(d, err);
        expect(text).not.toMatch(/\b[45]\d\d\b|_|boom|fetch/i);
        expect(text.length).toBeGreaterThan(10);
      }
    }
  });
});
