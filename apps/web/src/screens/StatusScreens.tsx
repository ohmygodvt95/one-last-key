import { LockKeyhole } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { Alert, Button } from '../components/ui';
import { useT } from '../i18n';
import { useSession } from '../session';

export function LoadingScreen() {
  const t = useT();
  return <div className="flex h-full items-center justify-center text-sm text-zinc-500">{t.loading}</div>;
}

export function LoginScreen() {
  const t = useT();
  const s = useSession();
  return (
    <AuthLayout title={t.appName}>
      <div className="space-y-6">
        <div className="flex items-start gap-3 text-sm text-zinc-600 dark:text-zinc-400">
          <LockKeyhole className="mt-0.5 shrink-0 text-accent-600" size={20} />
          <p>{t.tagline}</p>
        </div>
        <Button className="w-full" onClick={() => s.login()}>
          {t.signIn}
        </Button>
      </div>
    </AuthLayout>
  );
}

export function NotAllowedScreen() {
  const t = useT();
  const s = useSession();
  return (
    <AuthLayout title={t.notAllowedTitle}>
      <div className="space-y-5">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.notAllowedBody}</p>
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
        {s.error && <Alert>{s.error}</Alert>}
        <Button className="w-full" onClick={() => s.retry()}>
          {t.retry}
        </Button>
      </div>
    </AuthLayout>
  );
}
