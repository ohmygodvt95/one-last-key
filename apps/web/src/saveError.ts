import { ApiError } from '@my-password/core';
import { friendlyError } from './errors';
import type { Dict } from './i18n';

/** A readable message for a failed save: the server's limits get their own text, not "403 item_limit". */
export function saveErrorText(t: Dict, err: unknown): string {
  if (err instanceof ApiError && err.code === 'item_limit') return t.itemLimit;
  if (err instanceof ApiError && err.code === 'item_too_large') return t.itemTooLarge;
  // Server and network failures get a sentence, never a status or a code.
  if (err instanceof ApiError || err instanceof TypeError) return `${t.saveFailed}. ${friendlyError(t, err)}`;
  return `${t.saveFailed}: ${err instanceof Error ? err.message : String(err)}`;
}
