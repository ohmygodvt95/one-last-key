import { useSession } from './session';
import { SetupScreen } from './screens/Setup';
import { Landing } from './screens/Landing';
import { PRIVACY_PATH, Privacy } from './screens/Privacy';
import { ErrorScreen, LoadingScreen, NotAllowedScreen } from './screens/StatusScreens';
import { UnlockScreen } from './screens/Unlock';
import { VaultScreen } from './screens/Vault';

export function App({ googleLogin = false }: { googleLogin?: boolean }) {
  const s = useSession();
  // Readable whether or not someone is signed in (there is no router: Caddy serves index.html everywhere).
  if (window.location.pathname === PRIVACY_PATH) return <Privacy />;
  switch (s.state) {
    case 'loading':
      return <LoadingScreen />;
    case 'error':
      return <ErrorScreen />;
    case 'signedOut':
      return <Landing googleLogin={googleLogin} onLogin={(viaGoogle) => void s.login(viaGoogle)} />;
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
