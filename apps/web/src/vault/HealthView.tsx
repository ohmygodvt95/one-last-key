import { type HealthReport, type LoginItem, type VaultItem, analyzeHealth, isLogin, pwnedCount } from '@my-password/core';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Button, Skeleton, Spinner } from '../components/ui';
import { EntryIcon } from './EntryIcon';
import { useT } from '../i18n';

const BATCH = 150;

/** Scores every distinct password in small batches so large vaults do not freeze the page. */
function useScores(items: VaultItem[]) {
  const passwords = useMemo(
    () => [...new Set(items.filter((i) => !i.deletedAt && isLogin(i.data) && i.data.password).map((i) => (i.data as LoginItem['data']).password))],
    [items],
  );
  const [scores, setScores] = useState<Map<string, number> | null>(null);
  useEffect(() => {
    let live = true;
    setScores(null);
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
  }, [passwords]);
  return scores;
}

function Group({ title, count, tone, children }: { title: string; count: number; tone: 'bad' | 'warn'; children: ReactNode }) {
  const t = useT();
  return (
    <section className="rounded-card border bg-surface-raised p-4 shadow-raised sm:p-5">
      <h2 className="mb-2 flex items-center justify-between gap-3 text-sm font-semibold">
        {title}
        <Badge data-testid={`health-count-${title}`} tone={count === 0 ? 'success' : tone === 'bad' ? 'danger' : 'warning'} className="px-2 text-xs">
          {count}
        </Badge>
      </h2>
      {count === 0 ? <p className="text-sm text-fg-subtle">{t.healthNone}</p> : children}
    </section>
  );
}

function ItemLinks({ items, onOpen, extra }: { items: LoginItem[]; onOpen: (id: string) => void; extra?: (i: LoginItem) => ReactNode }) {
  const t = useT();
  return (
    <ul className="-mx-2">
      {items.map((i) => (
        <li key={i.id}>
          <button onClick={() => onOpen(i.id)} className="focus-ring flex h-10 w-full items-center gap-2.5 rounded-control px-2 text-left text-sm transition-colors hover:bg-surface-hover">
            <EntryIcon data={i.data} size={24} />
            <span className="min-w-0 flex-1 truncate font-medium">{i.data.name || t.untitled}</span>
            <span className="max-w-[45%] truncate text-xs text-fg-subtle">{i.data.username}</span>
            {extra?.(i)}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The score as a ring: the arc and its colour follow the number in the middle. */
function ScoreRing({ score, tone }: { score: number; tone: string }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-20 shrink-0">
      <svg viewBox="0 0 72 72" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="36" cy="36" r={r} fill="none" strokeWidth="6" className="stroke-surface-hover" />
        <circle cx="36" cy="36" r={r} fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} className={tone} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span data-testid="health-score" className="text-2xl font-semibold tracking-tight tabular-nums">
          {score}
        </span>
      </div>
    </div>
  );
}

export function HealthView({ items, onOpen }: { items: VaultItem[]; onOpen: (id: string) => void }) {
  const t = useT();
  const scores = useScores(items);
  const report: HealthReport | null = useMemo(() => (scores ? analyzeHealth(items, (pw) => scores.get(pw) ?? 4) : null), [items, scores]);
  const [pwned, setPwned] = useState<{ done: number; total: number; hits: Map<string, number> } | null>(null);
  const [pwnedError, setPwnedError] = useState(false);

  async function checkBreaches() {
    if (!report) return;
    const logins = items.filter((i): i is LoginItem => !i.deletedAt && isLogin(i.data) && !!i.data.password);
    const unique = [...new Set(logins.map((i) => i.data.password))];
    const counts = new Map<string, number>();
    setPwnedError(false);
    setPwned({ done: 0, total: unique.length, hits: new Map() });
    try {
      for (let n = 0; n < unique.length; n++) {
        counts.set(unique[n]!, await pwnedCount(unique[n]!));
        setPwned({ done: n + 1, total: unique.length, hits: new Map() });
      }
    } catch {
      setPwnedError(true);
      setPwned(null);
      return;
    }
    const hits = new Map<string, number>();
    for (const i of logins) if ((counts.get(i.data.password) ?? 0) > 0) hits.set(i.id, counts.get(i.data.password)!);
    setPwned({ done: unique.length, total: unique.length, hits });
  }

  if (!report) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-8 sm:py-8">
        <h1 className="text-xl font-semibold tracking-tight">{t.health}</h1>
        <div role="status" aria-label={t.healthAnalyzing} className="space-y-5">
          <Skeleton className="h-28 rounded-card" />
          <div className="grid gap-5 md:grid-cols-2">
            <Skeleton className="h-32 rounded-card" />
            <Skeleton className="h-32 rounded-card" />
          </div>
        </div>
      </div>
    );
  }
  const issues = report.weak.length + report.reused.length + report.old.length + report.insecureUrl.length + report.missing.length;
  const level = report.score >= 80 ? 'good' : report.score >= 50 ? 'fair' : 'poor';
  const ring = { good: 'stroke-success', fair: 'stroke-warning', poor: 'stroke-danger' }[level];
  const pwnedItems = pwned && pwned.done === pwned.total ? items.filter((i): i is LoginItem => pwned.hits.has(i.id)) : [];
  const busy = !!pwned && pwned.done < pwned.total;

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-8 sm:py-8">
      <h1 className="text-xl font-semibold tracking-tight">{t.health}</h1>
      <div className="flex items-center gap-5 rounded-card border bg-surface-raised p-5 shadow-raised">
        <ScoreRing score={report.score} tone={ring} />
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-md font-semibold">
            {level === 'good' ? <ShieldCheck size={18} className="text-success-text" /> : <ShieldAlert size={18} className={level === 'fair' ? 'text-warning-text' : 'text-danger-text'} />}
            {t.healthScore}
            <span className="font-normal text-fg-subtle">/ 100</span>
          </p>
          <p className="mt-1 text-sm text-fg-muted">{issues === 0 ? t.healthAllGood : t.healthIssues(issues)}</p>
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Group title={t.healthWeak} count={report.weak.length} tone="bad">
          <ItemLinks items={report.weak} onOpen={onOpen} />
        </Group>
        <Group title={t.healthReused} count={report.reused.length} tone="bad">
          {report.reused.map((g, n) => (
            <div key={n} className="mb-2 last:mb-0">
              <p className="text-xs text-fg-subtle">{t.healthReusedGroup(g.length)}</p>
              <ItemLinks items={g} onOpen={onOpen} />
            </div>
          ))}
        </Group>
        <Group title={t.healthOld} count={report.old.length} tone="warn">
          <ItemLinks items={report.old} onOpen={onOpen} />
        </Group>
        <Group title={t.healthInsecure} count={report.insecureUrl.length} tone="warn">
          <ItemLinks items={report.insecureUrl} onOpen={onOpen} />
        </Group>
        {report.missing.length > 0 && (
          <Group title={t.healthMissing} count={report.missing.length} tone="warn">
            <ItemLinks items={report.missing} onOpen={onOpen} />
          </Group>
        )}
      </div>
      <section className="space-y-3 rounded-card border bg-surface-raised p-4 shadow-raised sm:p-5">
        <h2 className="text-sm font-semibold">{t.pwnedTitle}</h2>
        <p className="max-w-2xl text-sm text-fg-muted">{t.pwnedBody}</p>
        <Button variant="secondary" disabled={busy} onClick={() => void checkBreaches()}>
          {busy && <Spinner size={15} />}
          {busy ? t.pwnedChecking(pwned!.done, pwned!.total) : t.pwnedButton}
        </Button>
        {pwnedError && <Alert>{t.pwnedFailed}</Alert>}
        {pwned && pwned.done === pwned.total && (pwnedItems.length === 0 ? <Alert tone="success">{t.pwnedClean}</Alert> : (
          <div data-testid="pwned-results">
            <p className="mb-1 text-sm font-medium text-danger-text">{t.pwnedFound}</p>
            <ItemLinks items={pwnedItems} onOpen={onOpen} extra={(i) => <Badge tone="danger">{t.pwnedTimes(pwned.hits.get(i.id) ?? 0)}</Badge>} />
          </div>
        ))}
      </section>
    </div>
  );
}
