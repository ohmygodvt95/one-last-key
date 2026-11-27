import { type HealthCheckId, type HealthReport, type LoginItem, healthIssueCount } from '@my-password/core';
import { BellOff, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Alert, Badge, Button, IconButton, Skeleton, Spinner } from '../components/ui';
import { type Dict, useT } from '../i18n';
import { EntryIcon } from './EntryIcon';
import type { BreachState } from './useHealth';

/** What the one button on a warning row does. */
type Fix = 'edit' | 'trash';
const ACTIONS: Record<HealthCheckId, { label: (t: Dict) => string; fix: Fix }> = {
  breached: { label: (t) => t.healthActions.changePassword, fix: 'edit' },
  weak: { label: (t) => t.healthActions.changePassword, fix: 'edit' },
  reused: { label: (t) => t.healthActions.changePassword, fix: 'edit' },
  old: { label: (t) => t.healthActions.changePassword, fix: 'edit' },
  missing: { label: (t) => t.healthActions.addPassword, fix: 'edit' },
  insecure: { label: (t) => t.healthActions.fixUrl, fix: 'edit' },
  twofa: { label: (t) => t.healthActions.addTotp, fix: 'edit' },
  duplicate: { label: (t) => t.healthActions.trashCopy, fix: 'trash' },
};

export type HealthHandlers = {
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onTrash: (id: string) => void;
  onIgnore: (item: LoginItem, check: HealthCheckId) => void;
};

/** One warning group: what is wrong, how many, and the items with one fix each. */
function Group({ title, help, count, tone, children, testId }: { title: string; help: string; count: number; tone: 'bad' | 'warn' | 'hint'; children: ReactNode; testId?: string }) {
  const t = useT();
  return (
    <section className="rounded-card border bg-surface-raised p-4 shadow-raised sm:p-5">
      <h2 className="flex items-center justify-between gap-3 text-sm font-semibold">
        {title}
        <Badge data-testid={`health-count-${title}`} tone={count === 0 ? 'success' : tone === 'bad' ? 'danger' : tone === 'warn' ? 'warning' : 'accent'} className="px-2 text-xs">
          {count}
        </Badge>
      </h2>
      {count === 0 ? (
        <p className="mt-2 text-sm text-fg-subtle">{t.healthNone}</p>
      ) : (
        <>
          <p className="mt-1 mb-2 text-xs text-fg-muted">{help}</p>
          <div data-testid={testId}>{children}</div>
        </>
      )}
    </section>
  );
}

function Rows({ items, check, h, extra, noAction }: { items: LoginItem[]; check: HealthCheckId; h: HealthHandlers; extra?: (i: LoginItem) => ReactNode; /** Rows that get no fix button (the copy to keep). */ noAction?: (i: LoginItem) => boolean }) {
  const t = useT();
  const action = ACTIONS[check];
  return (
    <ul className="-mx-2">
      {items.map((i) => {
        const name = i.data.name || t.untitled;
        return (
          <li key={i.id} className="flex min-h-11 items-center gap-1 rounded-control pr-1 transition-colors hover:bg-surface-hover has-[:focus-visible]:bg-surface-hover">
            <button type="button" onClick={() => h.onOpen(i.id)} className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch rounded-control px-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
              <EntryIcon data={i.data} size={24} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{name}</span>
                {i.data.username && <span className="block truncate text-xs text-fg-subtle">{i.data.username}</span>}
              </span>
              {extra?.(i)}
            </button>
            {!noAction?.(i) && (
              <Button variant="secondary" size="sm" className="shrink-0" aria-label={`${action.label(t)}: ${name}`} onClick={() => (action.fix === 'trash' ? h.onTrash(i.id) : h.onEdit(i.id))}>
                {action.label(t)}
              </Button>
            )}
            <IconButton label={t.healthIgnoreFor(name)} className="shrink-0" onClick={() => h.onIgnore(i, check)}>
              <BellOff size={15} />
            </IconButton>
          </li>
        );
      })}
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

/**
 * Watchtower: the score, the breach check (automatic, with a button to run it now), and one card
 * per kind of warning. Every row opens its item, offers the one fix that resolves it, and can be
 * ignored. The report and the breach state are computed by the vault screen (useHealth.ts).
 */
export function HealthView({ report, breach, ignoredCount, onRestoreIgnored, ...h }: HealthHandlers & { report: HealthReport | null; breach: BreachState; ignoredCount: number; onRestoreIgnored: () => void }) {
  const t = useT();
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
  const issues = healthIssueCount(report);
  const level = report.score >= 80 ? 'good' : report.score >= 50 ? 'fair' : 'poor';
  const ring = { good: 'stroke-success', fair: 'stroke-warning', poor: 'stroke-danger' }[level];
  const busy = breach.progress !== null;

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

      <section className="space-y-3 rounded-card border bg-surface-raised p-4 shadow-raised sm:p-5">
        <h2 className="flex items-center justify-between gap-3 text-sm font-semibold">
          {t.pwnedTitle}
          {breach.checkedAt && (
            <Badge data-testid={`health-count-${t.healthBreached}`} tone={report.breached.length ? 'danger' : 'success'} className="px-2 text-xs">
              {report.breached.length}
            </Badge>
          )}
        </h2>
        <p className="max-w-2xl text-sm text-fg-muted">{t.pwnedBody}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button variant="secondary" disabled={busy} onClick={breach.checkNow}>
            {busy && <Spinner size={15} />}
            {busy ? t.pwnedChecking(breach.progress!.done, breach.progress!.total) : t.pwnedButton}
          </Button>
          <p data-testid="breach-status" className="text-xs text-fg-subtle">
            {breach.enabled ? t.breachAutoOn : t.breachAutoOff} {breach.checkedAt ? t.breachLastChecked(t.dateTime(breach.checkedAt)) : t.breachNever}
          </p>
        </div>
        {breach.failed && <Alert>{t.pwnedFailed}</Alert>}
        {breach.checkedAt && !busy && report.breached.length === 0 && <Alert tone="success">{t.pwnedClean}</Alert>}
        {report.breached.length > 0 && (
          <div data-testid="pwned-results">
            <p className="mb-1 text-sm font-medium text-danger-text">{t.pwnedFound}</p>
            <Rows items={report.breached} check="breached" h={h} extra={(i) => <Badge tone="danger">{t.pwnedTimes(breach.hits.get(i.id) ?? 0)}</Badge>} />
          </div>
        )}
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <Group title={t.healthWeak} help={t.healthHelp.weak} count={report.weak.length} tone="bad">
          <Rows items={report.weak} check="weak" h={h} />
        </Group>
        <Group title={t.healthReused} help={t.healthHelp.reused} count={report.reused.length} tone="bad">
          {report.reused.map((g, n) => (
            <div key={n} className="mb-2 last:mb-0">
              <p className="text-xs text-fg-subtle">{t.healthReusedGroup(g.length)}</p>
              <Rows items={g} check="reused" h={h} />
            </div>
          ))}
        </Group>
        <Group title={t.healthOld} help={t.healthHelp.old} count={report.old.length} tone="warn">
          <Rows items={report.old} check="old" h={h} />
        </Group>
        <Group title={t.healthInsecure} help={t.healthHelp.insecure} count={report.insecureUrl.length} tone="warn">
          <Rows items={report.insecureUrl} check="insecure" h={h} />
        </Group>
        {report.missing.length > 0 && (
          <Group title={t.healthMissing} help={t.healthHelp.missing} count={report.missing.length} tone="warn">
            <Rows items={report.missing} check="missing" h={h} />
          </Group>
        )}
        {report.duplicates.length > 0 && (
          <Group title={t.healthDuplicates} help={t.healthHelp.duplicate} count={report.duplicates.length} tone="warn">
            {report.duplicates.map((g, n) => (
              <div key={n} className="mb-2 last:mb-0">
                <p className="text-xs text-fg-subtle">{t.healthDuplicateGroup(g.length)}</p>
                <Rows items={g} check="duplicate" h={h} noAction={(i) => i.id === g[0]!.id} />
              </div>
            ))}
          </Group>
        )}
        {report.twofa.length > 0 && (
          <Group title={t.healthTwofa} help={t.healthHelp.twofa} count={report.twofa.length} tone="hint">
            <Rows items={report.twofa} check="twofa" h={h} />
          </Group>
        )}
      </div>

      {ignoredCount > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-sm text-fg-subtle">
          <BellOff size={14} aria-hidden="true" />
          {t.healthIgnoredCount(ignoredCount)}
          <Button variant="ghost" size="sm" onClick={onRestoreIgnored}>
            {t.healthRestoreIgnored}
          </Button>
        </p>
      )}
    </div>
  );
}
