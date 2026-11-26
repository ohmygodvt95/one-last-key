import { type LoginData, type VaultItem, isLogin } from './items';

export type LoginItem = VaultItem & { data: LoginData };

export type HealthReport = {
  total: number;
  weak: LoginItem[];
  /** Groups of two or more logins sharing one password. */
  reused: LoginItem[][];
  old: LoginItem[];
  insecureUrl: LoginItem[];
  missing: LoginItem[];
  /** 0–100: share of logins without problems (old/insecure count half). */
  score: number;
};

export const OLD_AFTER_DAYS = 365;

/** Weak (score ≤ 2 on a 0–4 scale), reused, old, http-only and empty passwords among live logins. */
export function analyzeHealth(items: VaultItem[], score: (password: string) => number, now = new Date()): HealthReport {
  const logins = items.filter((i): i is LoginItem => !i.deletedAt && isLogin(i.data));
  const r: HealthReport = { total: logins.length, weak: [], reused: [], old: [], insecureUrl: [], missing: [], score: 100 };
  const byPassword = new Map<string, LoginItem[]>();
  const penalty = new Map<string, number>();
  const hit = (i: LoginItem, w: number) => penalty.set(i.id, Math.max(penalty.get(i.id) ?? 0, w));
  const cutoff = now.getTime() - OLD_AFTER_DAYS * 86_400_000;

  for (const i of logins) {
    const pw = i.data.password;
    if (!pw) {
      r.missing.push(i);
      hit(i, 1);
      continue;
    }
    byPassword.set(pw, [...(byPassword.get(pw) ?? []), i]);
    if (score(pw) <= 2) {
      r.weak.push(i);
      hit(i, 1);
    }
    const changed = i.data.passwordUpdatedAt ? Date.parse(i.data.passwordUpdatedAt) : NaN;
    if (Number.isFinite(changed) && changed < cutoff) {
      r.old.push(i);
      hit(i, 0.5);
    }
    if (i.data.urls.some((u) => /^http:\/\//i.test(u.url.trim()))) {
      r.insecureUrl.push(i);
      hit(i, 0.5);
    }
  }
  for (const group of byPassword.values()) {
    if (group.length < 2) continue;
    r.reused.push(group);
    for (const i of group) hit(i, 1);
  }
  const lost = [...penalty.values()].reduce((a, b) => a + b, 0);
  r.score = r.total ? Math.round(100 * (1 - lost / r.total)) : 100;
  return r;
}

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
