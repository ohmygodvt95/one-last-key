import {
  type BreachRecord,
  type HealthReport,
  type LoginItem,
  type VaultItem,
  type VaultStore,
  analyzeHealth,
  breachCandidates,
  breachPlan,
  checkBreaches,
  currentHits,
  getSettings,
  isArchived,
  isLogin,
  mergeBreach,
  pwnedCount,
  sameHits,
  saveBreachRecord,
} from '@my-password/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const BATCH = 150;

/** Scores every distinct password in small batches so large vaults do not freeze the page. */
function useScores(items: VaultItem[]) {
  const passwords = useMemo(
    () => [...new Set(items.filter((i) => !i.deletedAt && isLogin(i.data) && !isArchived(i.data) && i.data.password).map((i) => (i.data as LoginItem['data']).password))],
    [items],
  );
  const key = passwords.join('\n');
  const [scores, setScores] = useState<Map<string, number> | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const { passwordScore } = await import('../strength');
      const out = new Map<string, number>();
      for (let i = 0; i < passwords.length && live; i += BATCH) {
        for (const pw of passwords.slice(i, i + BATCH)) out.set(pw, passwordScore(pw));
        await new Promise((r) => setTimeout(r, 0));
      }
      if (live) setScores(out);
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return scores;
}

/** The vault's health report, or null while passwords are still being scored. */
export function useHealthReport(items: VaultItem[], breached: ReadonlyMap<string, number>): HealthReport | null {
  const scores = useScores(items);
  // A password not scored yet (just added) counts as fine until the next pass, instead of flashing a warning.
  return useMemo(() => (scores ? analyzeHealth(items, (pw) => scores.get(pw) ?? 4, new Date(), { breached }) : null), [items, scores, breached]);
}

/** Wait after the vault changes before checking, so a burst of edits makes one run. */
export const BREACH_AUTO_DELAY_MS = 2000;
/** After a failed automatic run (offline, service down), leave it alone for a while. */
export const BREACH_RETRY_MS = 10 * 60_000;

export type BreachState = {
  /** The automatic check is on (Settings → Security). */
  enabled: boolean;
  /** Item id → breach count, for logins whose current password was checked. */
  hits: ReadonlyMap<string, number>;
  /** When every password was last checked; null if never. */
  checkedAt: string | null;
  /** Progress of a run started by hand. */
  progress: { done: number; total: number } | null;
  /** The last run started by hand failed. */
  failed: boolean;
  /** Checks every password now. */
  checkNow: () => void;
};

/**
 * Keeps the breach results current: a full check when the last one is over a week old, and a
 * check of just the logins that changed since. Only 5-character hash prefixes are sent
 * (pwnedCount). Results live in the encrypted settings item, never in browser storage; with the
 * automatic check switched off, a manual run's results stay in memory for this session only.
 */
export function useBreachCheck(store: VaultStore, items: VaultItem[], count: (password: string) => Promise<number> = pwnedCount): BreachState {
  const settings = useMemo(() => getSettings(items).data, [items]);
  const enabled = settings.breachCheck !== false;
  const [session, setSession] = useState<BreachRecord | undefined>(undefined);
  const record = enabled ? settings.breach : session;
  const [covered, setCovered] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const retryAt = useRef(0);
  const gone = useRef({ aborted: false });
  const latest = useRef({ items, record, enabled, covered });
  latest.current = { items, record, enabled, covered };
  useEffect(() => {
    const signal = gone.current;
    signal.aborted = false;
    return () => {
      signal.aborted = true; // locked or signed out: stop asking and never write
    };
  }, []);

  const run = useCallback(
    async (manual: boolean) => {
      if (busy.current) return;
      const at = latest.current;
      const plan = manual ? { full: true, targets: breachCandidates(at.items) } : breachPlan(at.items, at.record, new Date(), at.covered);
      if (plan.targets.length === 0) return;
      busy.current = true;
      if (manual) {
        setFailed(false);
        setProgress({ done: 0, total: new Set(plan.targets.map((i) => i.data.password)).size });
      }
      try {
        const results = await checkBreaches(plan.targets, count, manual ? (done, total) => setProgress({ done, total }) : undefined, gone.current);
        if (gone.current.aborted) return;
        const next = mergeBreach(at.record, plan, results, at.items);
        if (!latest.current.enabled) setSession(next);
        else if (plan.full || !at.record || !sameHits(next.hits, at.record.hits)) await saveBreachRecord(store, next);
        setCovered((c) => Math.max(c, next.revision)); // nothing new to store: remember it for this session
      } catch {
        if (gone.current.aborted) return;
        if (manual) setFailed(true);
        else retryAt.current = Date.now() + BREACH_RETRY_MS;
      } finally {
        busy.current = false;
        if (manual && !gone.current.aborted) setProgress(null);
      }
    },
    [store, count],
  );

  useEffect(() => {
    if (!enabled || Date.now() < retryAt.current) return;
    if (breachPlan(items, record, new Date(), covered).targets.length === 0) return;
    const id = setTimeout(() => void run(false), BREACH_AUTO_DELAY_MS);
    return () => clearTimeout(id);
  }, [enabled, items, record, covered, run]);

  const hits = useMemo(() => currentHits(items, record, covered), [items, record, covered]);
  const checkNow = useCallback(() => void run(true), [run]);
  return { enabled, hits, checkedAt: record?.at ?? null, progress, failed, checkNow };
}
