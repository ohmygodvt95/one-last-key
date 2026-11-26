import { type HealthReport, type LoginItem, type VaultItem, analyzeHealth, isLogin, pwnedCount } from '@my-password/core';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Alert, Button, cx } from '../components/ui';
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
    <section className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="mb-2 flex items-center justify-between text-sm font-semibold">
        {title}
        <span
          data-testid={`health-count-${title}`}
          className={cx(
            'rounded-full px-2 py-0.5 text-xs tabular-nums',
            count === 0 ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : tone === 'bad' ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200',
          )}
        >
          {count}
        </span>
      </h2>
      {count === 0 ? <p className="text-sm text-zinc-500">{t.healthNone}</p> : children}
    </section>
  );
}

function ItemLinks({ items, onOpen, extra }: { items: LoginItem[]; onOpen: (id: string) => void; extra?: (i: LoginItem) => ReactNode }) {
  const t = useT();
  return (
    <ul className="-mx-2">
      {items.map((i) => (
        <li key={i.id}>
          <button onClick={() => onOpen(i.id)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800">
            <span className="min-w-0 flex-1 truncate font-medium">{i.data.name || t.untitled}</span>
            <span className="truncate text-xs text-zinc-500">{i.data.username}</span>
            {extra?.(i)}
          </button>
        </li>
      ))}
    </ul>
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

  if (!report) return <p className="p-10 text-center text-sm text-zinc-500">{t.healthAnalyzing}</p>;
  const issues = report.weak.length + report.reused.length + report.old.length + report.insecureUrl.length + report.missing.length;
  const color = report.score >= 80 ? 'text-emerald-600' : report.score >= 50 ? 'text-amber-600' : 'text-red-600';
  const pwnedItems = pwned && pwned.done === pwned.total ? items.filter((i): i is LoginItem => pwned.hits.has(i.id)) : [];

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-5 sm:p-8">
      <div className="flex items-center gap-4">
        {report.score >= 80 ? <ShieldCheck className="size-10 text-emerald-600" /> : <ShieldAlert className={cx('size-10', color)} />}
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t.health}</h1>
          <p className="text-sm text-zinc-500">
            {t.healthScore}: <span data-testid="health-score" className={cx('text-lg font-semibold tabular-nums', color)}>{report.score}</span>/100
          </p>
        </div>
      </div>
      {issues === 0 && <Alert tone="info">{t.healthAllGood}</Alert>}
      <div className="grid gap-4 md:grid-cols-2">
        <Group title={t.healthWeak} count={report.weak.length} tone="bad">
          <ItemLinks items={report.weak} onOpen={onOpen} />
        </Group>
        <Group title={t.healthReused} count={report.reused.length} tone="bad">
          {report.reused.map((g, n) => (
            <div key={n} className="mb-2">
              <p className="text-xs text-zinc-500">{t.healthReusedGroup(g.length)}</p>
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
      <section className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-sm font-semibold">{t.pwnedTitle}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.pwnedBody}</p>
        <Button variant="secondary" disabled={!!pwned && pwned.done < pwned.total} onClick={() => void checkBreaches()}>
          {pwned && pwned.done < pwned.total ? t.pwnedChecking(pwned.done, pwned.total) : t.pwnedButton}
        </Button>
        {pwnedError && <Alert>{t.pwnedFailed}</Alert>}
        {pwned && pwned.done === pwned.total && (pwnedItems.length === 0 ? <Alert tone="info">{t.pwnedClean}</Alert> : (
          <div data-testid="pwned-results">
            <p className="mb-1 text-sm font-medium text-red-700 dark:text-red-400">{t.pwnedFound}</p>
            <ItemLinks items={pwnedItems} onOpen={onOpen} extra={(i) => <span className="text-xs text-red-600">{t.pwnedTimes(pwned.hits.get(i.id) ?? 0)}</span>} />
          </div>
        ))}
      </section>
    </div>
  );
}
