import { useEffect } from 'react';
import type { BootView } from './boot/hint';
import { useT } from './i18n';
import { useSession } from './session';
import { SetupScreen } from './screens/Setup';
import { Landing } from './screens/Landing';
import { PRIVACY_PATH, Privacy } from './screens/Privacy';
import { ErrorScreen, NotAllowedScreen, Splash } from './screens/StatusScreens';
import { UnlockScreen } from './screens/Unlock';
import { VaultScreen } from './screens/Vault';

/**
 * `initialView` is what the HTML of the page already shows while the session is being restored
 * (boot/hint.ts): the landing page for a visitor at "/" with no sign of a session, a splash for
 * everyone else. The app renders the same thing until it knows better, so nothing changes on
 * screen when it takes over.
 */
export function App({ googleLogin = false, analytics = false, initialView = 'app' }: { googleLogin?: boolean; analytics?: boolean; initialView?: BootView }) {
  const s = useSession();
  const t = useT();
  const privacy = window.location.pathname === PRIVACY_PATH;
  const landing = !privacy && (s.state === 'signedOut' || (s.state === 'loading' && initialView === 'landing'));
  useEffect(() => {
    document.title = landing ? `${t.appName} — ${t.landing.metaTitle}` : t.appName;
  }, [landing, t]);
  // Readable whether or not someone is signed in (there is no router: Caddy serves index.html everywhere).
  if (privacy) return <Privacy analytics={analytics} />;
  if (landing) return <Landing googleLogin={googleLogin} onLogin={(viaGoogle) => void s.login(viaGoogle)} />;
  switch (s.state) {
    case 'loading':
    case 'signedOut':
      return <Splash />;
    case 'error':
      return <ErrorScreen />;
    case 'notAllowed':
      return <NotAllowedScreen />;
    case 'needsSetup':
    case 'showRecovery':
      return <SetupScreen />;
    case 'locked':
      return <UnlockScreen />;
    case 'unlocked':
      return <VaultScreen />;
  }
}
