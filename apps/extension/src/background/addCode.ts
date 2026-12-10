import { type LoginData, type VaultItem, isArchived, isLogin, matchingLogins } from '@my-password/core';
import { RpcError, type TotpDraft, type TotpTarget, type TotpTargetOption } from '../shared/messages';
import { type ReadKey, normalizeKey } from './qrScan';
import { getSession, removeSession, setSession } from './storage';
import { getStore } from './vault';

const PENDING_MS = 10 * 60_000;
const same = (a: string, b: string) => !!a && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Logins a new 2FA key could belong to: those of the open site and those named after the issuer.
 * The one for the key's account comes first and is suggested; else the first without a key yet.
 */
export function codeTargets(items: VaultItem[], pageUrl: string | null, issuer: string, account: string): { targets: TotpTargetOption[]; suggested: string | null } {
  const found = new Map<string, LoginData>();
  const ofSite = new Set<string>();
  if (pageUrl) for (const m of matchingLogins(items, pageUrl)) (found.set(m.item.id, m.item.data), ofSite.add(m.item.id));
  if (issuer) for (const i of items) if (!found.has(i.id) && !i.deletedAt && isLogin(i.data) && !isArchived(i.data) && same(i.data.name, issuer)) found.set(i.id, i.data);
  const targets = [...found].map(([id, d]): TotpTargetOption => ({ id, name: d.name, username: d.username, url: d.urls[0]?.url ?? '', hasTotp: !!d.totp?.trim() }));
  // For this account, then the open site's, then named after the issuer; logins that already have a key last.
  const rank = (x: TotpTargetOption) => (same(x.username, account) ? 0 : x.hasTotp ? 3 : ofSite.has(x.id) ? 1 : 2);
  targets.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  const first = targets[0];
  return { targets, suggested: first && rank(first) < 3 ? first.id : null };
}

/** Keeps a key read from a QR code or typed, and tells the popup where it could go. */
export async function prepareKey(key: ReadKey, pageUrl: string | null): Promise<TotpDraft> {
  const s = await getStore();
  await setSession({ pendingTotp: { uri: key.uri, until: Date.now() + PENDING_MS } });
  return { issuer: key.issuer, account: key.account, pageUrl, ...codeTargets(s.items(), pageUrl, key.issuer, key.account) };
}

export const checkTypedKey = (key: unknown, pageUrl: string | null) => prepareKey(normalizeKey(key), pageUrl);

/** Saves the waiting key into a login (replacing its key) or into a new one; returns that login's id. */
export async function saveCode(target: TotpTarget): Promise<{ id: string }> {
  const { pendingTotp } = await getSession('pendingTotp');
  if (!pendingTotp || pendingTotp.until < Date.now()) throw new RpcError('scan_expired');
  const s = await getStore();
  const totp = pendingTotp.uri;
  let id: string;
  if ('id' in target) {
    const it = s.get(target.id);
    if (!it || it.deletedAt || !isLogin(it.data)) throw new RpcError('not_found');
    id = (await s.save(it.id, { ...it.data, totp }, it.revision)).id;
  } else {
    const url = String(target.url ?? '').trim();
    const name = String(target.name ?? '').trim();
    if (!name) throw new RpcError('bad_request');
    id = (
      await s.save(null, {
        kind: 'login', name, urls: url ? [{ url, match: 'domain' }] : [], username: String(target.username ?? ''), password: '',
        notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null, totp,
      })
    ).id;
  }
  await removeSession('pendingTotp');
  return { id };
}
