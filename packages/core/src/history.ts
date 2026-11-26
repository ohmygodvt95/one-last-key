import type { LoginData } from './items';

export const PASSWORD_HISTORY_MAX = 10;

/** Applies an edit; if the password changed, the old one goes to `history` (newest first). */
export function withPasswordChange(before: LoginData, after: LoginData, now = new Date()): LoginData {
  if (after.password === before.password) return after;
  const history = before.password
    ? [{ password: before.password, changedAt: before.passwordUpdatedAt ?? now.toISOString() }, ...(before.history ?? [])].slice(0, PASSWORD_HISTORY_MAX)
    : (before.history ?? []);
  return { ...after, history, passwordUpdatedAt: now.toISOString() };
}
