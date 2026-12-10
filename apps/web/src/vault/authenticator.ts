import { type VaultItem, isArchived, isLogin } from '@my-password/core';
import { fold } from './filters';

/** What one card of the Authenticator screen needs. The code itself is computed from `secret` on screen. */
export type AuthEntry = { id: string; name: string; username: string; url: string; secret: string; favorite: boolean };

/**
 * Logins that hold a 2FA key, for the Authenticator screen: not in the trash, not archived,
 * favourites first and then by name; `query` matches name, username or site, ignoring case and accents.
 */
export function authenticatorEntries(items: VaultItem[], query: string): AuthEntry[] {
  const q = fold(query.trim());
  return items
    .filter((i) => !i.deletedAt && isLogin(i.data) && !isArchived(i.data) && !!i.data.totp?.trim())
    .map((i) => {
      const d = i.data as Extract<VaultItem['data'], { kind: 'login' }>;
      return { id: i.id, name: d.name, username: d.username, url: d.urls[0]?.url ?? '', secret: d.totp!.trim(), favorite: d.favorite };
    })
    .filter((e) => !q || [e.name, e.username, e.url].some((s) => fold(s).includes(q)))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}
