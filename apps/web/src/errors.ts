import { ApiError } from '@my-password/core';
import type { Dict } from './i18n';

const OFFLINE = /failed to fetch|fetch failed|networkerror|network request failed|load failed|err_network|timeout/i;

/**
 * A sentence a person can act on for a failed request. Server codes and status numbers are
 * never shown; anything unrecognised gets the generic message.
 */
export function friendlyError(t: Dict, err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'item_limit') return t.itemLimit;
    if (err.code === 'item_too_large' || err.status === 413) return t.itemTooLarge;
    if (err.code === 'invalid_code') return t.recoveryTotpBadCode;
    if (err.code === 'totp_locked') return t.recoveryTotpLocked;
    if (err.status === 404) return t.errNotFound;
    if (err.status === 429) return t.errRateLimited;
    if (err.status === 401 || err.status === 403) return t.errForbidden;
    if (err.status >= 500) return t.errServer;
    return t.errUnknown;
  }
  if (err instanceof TypeError || (err instanceof Error && OFFLINE.test(err.message))) return t.errOffline;
  return t.errUnknown;
}
