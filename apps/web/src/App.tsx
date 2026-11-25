import { useSession } from './session';
import { SetupScreen } from './screens/Setup';
import { ErrorScreen, LoadingScreen, LoginScreen, NotAllowedScreen } from './screens/StatusScreens';
import { UnlockScreen } from './screens/Unlock';
import { VaultScreen } from './screens/Vault';

export function App() {
  const s = useSession();
  switch (s.state) {
    case 'loading':
      return <LoadingScreen />;
    case 'error':
      return <ErrorScreen />;
    case 'signedOut':
      return <LoginScreen />;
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
