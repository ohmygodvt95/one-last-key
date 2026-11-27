import type { LoginItem } from './health';
import { type BreachRecord, type VaultItem, isArchived, isLogin } from './items';

export const BREACH_RECHECK_DAYS = 7;

/** Logins the breach check looks at: live, unarchived, with a password. */
export const breachCandidates = (items: VaultItem[]): LoginItem[] =>
  items.filter((i): i is LoginItem => !i.deletedAt && isLogin(i.data) && !isArchived(i.data) && !!i.data.password);

/** Reads a stored record, dropping anything malformed (it comes from a decrypted blob any client version may have written). */
export function normalizeBreachRecord(v: unknown): BreachRecord | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const { at, revision, hits } = v as Record<string, unknown>;
  if (typeof at !== 'string' || !Number.isFinite(Date.parse(at)) || typeof revision !== 'number' || !Number.isFinite(revision) || !hits || typeof hits !== 'object' || Array.isArray(hits)) return undefined;
  const clean: Record<string, number> = {};
  for (const [id, n] of Object.entries(hits)) if (typeof n === 'number' && n > 0) clean[id] = n;
  return { at, revision, hits: clean };
}

export type BreachPlan = { /** Every password is due (first run, or the last full check is over a week old). */ full: boolean; targets: LoginItem[] };

/**
 * What to check now. A full run when there is no record or it is older than BREACH_RECHECK_DAYS;
 * otherwise only logins changed since the record (the server hands out revisions from one
 * counter per vault, so a higher revision is a later change). `covered` is the highest revision
 * already checked in this session without the record having been rewritten.
 */
export function breachPlan(items: VaultItem[], record: BreachRecord | undefined, now = new Date(), covered = 0): BreachPlan {
  const candidates = breachCandidates(items);
  const age = record ? now.getTime() - Date.parse(record.at) : Infinity;
  if (!record || age > BREACH_RECHECK_DAYS * 86_400_000 || age < 0) return { full: true, targets: candidates };
  const since = Math.max(record.revision, covered);
  return { full: false, targets: candidates.filter((i) => i.revision > since) };
}

/**
 * Looks up each distinct password once (in order) and returns item id → breach count for every
 * target, 0 included. `count` is pwnedCount: only a 5-character hash prefix leaves the device.
 * Rejects if a lookup fails; nothing partial is returned.
 */
export async function checkBreaches(targets: LoginItem[], count: (password: string) => Promise<number>, onProgress?: (done: number, total: number) => void, signal?: { aborted: boolean }): Promise<Map<string, number>> {
  const unique = [...new Set(targets.map((i) => i.data.password))];
  const counts = new Map<string, number>();
  onProgress?.(0, unique.length);
  for (let n = 0; n < unique.length; n++) {
    if (signal?.aborted) throw new Error('aborted');
    counts.set(unique[n]!, await count(unique[n]!));
    onProgress?.(n + 1, unique.length);
  }
  return new Map(targets.map((i) => [i.id, counts.get(i.data.password) ?? 0]));
}

/** The highest revision among items: everything up to it is covered once a check of `items` is done. */
export const maxRevision = (items: VaultItem[]): number => items.reduce((m, i) => Math.max(m, i.revision), 0);

/**
 * The record after a run: a full run replaces the hits and the date; a partial one updates the
 * checked items and keeps the date. Hits of logins that are gone (trashed, archived, password
 * removed) are dropped either way.
 */
export function mergeBreach(record: BreachRecord | undefined, plan: BreachPlan, results: ReadonlyMap<string, number>, items: VaultItem[], now = new Date()): BreachRecord {
  const live = new Set(breachCandidates(items).map((i) => i.id));
  const hits: Record<string, number> = {};
  if (!plan.full) for (const [id, n] of Object.entries(record?.hits ?? {})) if (live.has(id) && !results.has(id)) hits[id] = n;
  for (const [id, n] of results) if (n > 0 && live.has(id)) hits[id] = n;
  return { at: plan.full || !record ? now.toISOString() : record.at, revision: maxRevision(items), hits };
}

export const sameHits = (a: Record<string, number>, b: Record<string, number>): boolean => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

/**
 * The hits that can be trusted right now: of live candidates whose current revision the check
 * has seen. A login edited since (its password may have changed) shows nothing until re-checked.
 */
export function currentHits(items: VaultItem[], record: BreachRecord | undefined, covered = 0): Map<string, number> {
  const out = new Map<string, number>();
  if (!record) return out;
  const since = Math.max(record.revision, covered);
  for (const i of breachCandidates(items)) {
    const n = record.hits[i.id];
    if (n && i.revision <= since) out.set(i.id, n);
  }
  return out;
}
