import { AuthLayout } from '../components/AuthLayout';
import { Alert, Button, Skeleton, SkeletonRows } from '../components/ui';
import { friendlyError } from '../errors';
import { useT } from '../i18n';
import { useSession } from '../session';

/** While the session is being restored: the outline of the vault, so the page does not jump when it arrives. */
export function LoadingScreen() {
  const t = useT();
  return (
    <div className="flex h-full" aria-busy="true">
      <div className="hidden w-60 shrink-0 space-y-2 border-r bg-surface-sunken p-3 md:block">
        <div className="mb-5 flex items-center gap-2.5">
          <Skeleton className="size-8" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-2.5 w-32" />
          </div>
        </div>
        {[70, 55, 80, 60, 45, 65].map((w, i) => (
          <Skeleton key={i} className="h-5" style={{ width: `${w}%` }} />
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center gap-2 border-b bg-surface-raised px-4">
          <Skeleton className="h-9 max-w-xl flex-1" />
          <Skeleton className="ml-auto h-8 w-24" />
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="w-full bg-surface-raised pt-3 md:w-80 md:shrink-0 md:border-r lg:w-88">
            <SkeletonRows count={7} label={t.loading} />
          </div>
          <div className="hidden flex-1 md:block" />
        </div>
      </div>
    </div>
  );
}

export function NotAllowedScreen() {
  const t = useT();
  const s = useSession();
  return (
    <AuthLayout title={t.notAllowedTitle}>
      <div className="space-y-5">
        <p className="text-sm text-fg-muted">{t.notAllowedBody}</p>
        <Button variant="secondary" className="w-full" onClick={() => s.signOut()}>
          {t.signOut}
        </Button>
      </div>
    </AuthLayout>
  );
}

export function ErrorScreen() {
  const t = useT();
  const s = useSession();
  return (
    <AuthLayout title={t.errorTitle}>
      <div className="space-y-5">
        {s.error && <Alert>{friendlyError(t, new Error(s.error))}</Alert>}
        <Button className="w-full" onClick={() => s.retry()}>
          {t.retry}
        </Button>
      </div>
    </AuthLayout>
  );
}
