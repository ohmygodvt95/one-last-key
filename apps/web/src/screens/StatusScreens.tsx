import { AuthFrame, AuthLayout } from '../components/AuthLayout';
import { Alert, Button, LogoTile } from '../components/ui';
import { friendlyError } from '../errors';
import { useT } from '../i18n';
import { useSession } from '../session';

/**
 * While the session is being restored, for someone who is expected to be signed in: the frame of
 * the screen that comes next (unlock, or create a vault) with the logo where its card will be.
 * No spinner and no skeleton, and nothing moves when the card arrives. The same markup is in the
 * HTML of the page (prerender.tsx), so it is on screen before the app has loaded.
 */
export function Splash() {
  const t = useT();
  return (
    <AuthFrame>
      <div role="status" aria-label={t.loading} className="flex justify-center pt-8">
        <LogoTile size={56} />
      </div>
    </AuthFrame>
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
