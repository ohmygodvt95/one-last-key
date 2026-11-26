import type { LoginData } from './items';

export const PASSWORD_HISTORY_MAX = 10;

/**
 * Applies an edit; if the password changed, the old one goes to `history` (newest first).
 * `before` is undefined for a new item: a non-empty password then records when it was set.
 */
export function withPasswordChange(before: LoginData | undefined, after: LoginData, now = new Date()): LoginData {
  if (!before) return after.password ? { ...after, passwordUpdatedAt: now.toISOString() } : after;
  if (after.password === before.password) return after;
  const history = before.password
    ? [{ password: before.password, changedAt: before.passwordUpdatedAt ?? now.toISOString() }, ...(before.history ?? [])].slice(0, PASSWORD_HISTORY_MAX)
    : (before.history ?? []);
  return { ...after, history, passwordUpdatedAt: now.toISOString() };
}
