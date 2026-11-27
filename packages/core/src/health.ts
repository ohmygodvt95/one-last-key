import { registrableDomain } from './domain';
import { type HealthCheckId, type LoginData, type VaultItem, healthIgnores, isArchived, isLogin } from './items';
import { supportsTotp } from './twofa';

export type LoginItem = VaultItem & { data: LoginData };

export type HealthReport = {
  total: number;
  weak: LoginItem[];
  /** Groups of two or more accounts sharing one password (exact copies of one account count once). */
  reused: LoginItem[][];
  old: LoginItem[];
  insecureUrl: LoginItem[];
  missing: LoginItem[];
  /** Logins whose password appears in known breaches (from the breach check's results). */
  breached: LoginItem[];
  /** Groups of logins with the same site, username and password. */
  duplicates: LoginItem[][];
  /** Logins without a 2FA key on a site known to support one. */
  twofa: LoginItem[];
  /** The warnings that apply to each item, most serious first. */
  byItem: Map<string, HealthCheckId[]>;
  /** How many warnings were left out because the person ignored them. */
  ignored: number;
  /** 0–100: share of logins without problems (old/insecure count half; duplicates and 2FA hints do not count). */
  score: number;
};

export const OLD_AFTER_DAYS = 365;

/** Most serious first; also the order warnings are shown in. */
export const HEALTH_ORDER: readonly HealthCheckId[] = ['breached', 'weak', 'reused', 'missing', 'old', 'insecure', 'duplicate', 'twofa'];
const PENALTY: Record<HealthCheckId, number> = { breached: 1, weak: 1, reused: 1, missing: 1, old: 0.5, insecure: 0.5, duplicate: 0, twofa: 0 };

/** Same account saved twice: same site(s), username and password. Without a site, the name stands in. */
function accountKey(d: LoginData): string {
  const sites = [...new Set(d.urls.map((u) => registrableDomain(u.url) ?? u.url.trim().toLowerCase()).filter(Boolean))].sort();
  return JSON.stringify([sites.length ? sites : ['', d.name.trim().toLowerCase()], d.username.trim().toLowerCase(), d.password]);
}

/**
 * Everything worth a second look among live, unarchived logins: breached, weak (score ≤ 2 on a
 * 0–4 scale), reused, empty, old and http-only passwords, exact duplicates, and sites where 2FA
 * could be turned on. A warning the person ignored on an item (`healthIgnore`) is left out.
 */
export function analyzeHealth(
  items: VaultItem[],
  score: (password: string) => number,
  now = new Date(),
  opts: { /** Item id → breach count, from the breach check. */ breached?: ReadonlyMap<string, number> } = {},
): HealthReport {
  const logins = items.filter((i): i is LoginItem => !i.deletedAt && isLogin(i.data) && !isArchived(i.data));
  const r: HealthReport = { total: logins.length, weak: [], reused: [], old: [], insecureUrl: [], missing: [], breached: [], duplicates: [], twofa: [], byItem: new Map(), ignored: 0, score: 100 };
  const byPassword = new Map<string, LoginItem[]>();
  const byAccount = new Map<string, LoginItem[]>();
  const cutoff = now.getTime() - OLD_AFTER_DAYS * 86_400_000;
  const ignores = new Map(logins.map((i) => [i.id, healthIgnores(i.data)]));
  /** Records a warning unless ignored; returns whether it stands. */
  const flag = (i: LoginItem, check: HealthCheckId): boolean => {
    if (ignores.get(i.id)!.includes(check)) {
      r.ignored++;
      return false;
    }
    r.byItem.set(i.id, [...(r.byItem.get(i.id) ?? []), check]);
    return true;
  };
  const unflag = (i: LoginItem, check: HealthCheckId) => r.byItem.set(i.id, (r.byItem.get(i.id) ?? []).filter((c) => c !== check));

  for (const i of logins) {
    const pw = i.data.password;
    if (!pw) {
      if (flag(i, 'missing')) r.missing.push(i);
      continue;
    }
    byPassword.set(pw, [...(byPassword.get(pw) ?? []), i]);
    const key = accountKey(i.data);
    byAccount.set(key, [...(byAccount.get(key) ?? []), i]);
    if ((opts.breached?.get(i.id) ?? 0) > 0 && flag(i, 'breached')) r.breached.push(i);
    if (score(pw) <= 2 && flag(i, 'weak')) r.weak.push(i);
    const changed = i.data.passwordUpdatedAt ? Date.parse(i.data.passwordUpdatedAt) : NaN;
    if (Number.isFinite(changed) && changed < cutoff && flag(i, 'old')) r.old.push(i);
    if (i.data.urls.some((u) => /^http:\/\//i.test(u.url.trim())) && flag(i, 'insecure')) r.insecureUrl.push(i);
    if (!i.data.totp && i.data.urls.some((u) => supportsTotp(u.url)) && flag(i, 'twofa')) r.twofa.push(i);
  }
  for (const group of byPassword.values()) {
    // Copies of one account are a duplicate, not a reuse: reuse needs two different accounts.
    if (new Set(group.map((i) => accountKey(i.data))).size < 2) continue;
    const shown = group.filter((i) => flag(i, 'reused'));
    if (shown.length >= 2) r.reused.push(shown);
    else for (const i of shown) unflag(i, 'reused'); // nothing left to compare with
  }
  for (const group of byAccount.values()) {
    if (group.length < 2) continue;
    const shown = group.filter((i) => flag(i, 'duplicate'));
    if (shown.length >= 2) r.duplicates.push(shown);
    else for (const i of shown) unflag(i, 'duplicate');
  }
  let lost = 0;
  for (const [id, checks] of r.byItem) {
    const sorted = HEALTH_ORDER.filter((c) => checks.includes(c));
    if (sorted.length) r.byItem.set(id, sorted);
    else r.byItem.delete(id);
    lost += Math.max(0, ...sorted.map((c) => PENALTY[c]));
  }
  r.score = r.total ? Math.round(100 * (1 - lost / r.total)) : 100;
  return r;
}

/** Number of warnings in a report (a reuse or duplicate group counts once). */
export const healthIssueCount = (r: HealthReport): number =>
  r.breached.length + r.weak.length + r.reused.length + r.missing.length + r.old.length + r.insecureUrl.length + r.duplicates.length + r.twofa.length;

/** How often a password appears in known breaches (Have I Been Pwned, k-anonymity:
 * only the first 5 hex characters of its SHA-1 leave the device). */
export async function pwnedCount(password: string, fetchImpl: typeof fetch = (...a) => fetch(...a)): Promise<number> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password)));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const res = await fetchImpl(`https://api.pwnedpasswords.com/range/${hex.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' } });
  if (!res.ok) throw new Error(`pwned passwords: HTTP ${res.status}`);
  const suffix = hex.slice(5);
  for (const line of (await res.text()).split(/\r?\n/)) {
    const [s, n] = line.trim().split(':');
    if (s === suffix) return Number(n) || 0;
  }
  return 0;
}
