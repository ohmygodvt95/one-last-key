import './styles.css';
import { LogoTile, Spinner } from '@my-password/ui';
import { Check, CircleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { errorText, loadLang, t } from './i18n';
import { rpc } from './shared/messages';
import { followSystemTheme } from './theme';

/** How long "signed in" stays readable before the tab closes itself. */
const CLOSE_AFTER_MS = 900;

// Redirect target of the sign-in flow: hand the code to the service worker, then close.
function Callback() {
  const [state, setState] = useState<{ step: 'working' | 'done' } | { step: 'failed'; reason: string }>({ step: 'working' });
  useEffect(() => {
    rpc({ type: 'authCallback', url: location.href }).then(
      () => {
        setState({ step: 'done' });
        setTimeout(() => window.close(), CLOSE_AFTER_MS);
      },
      (e) => setState({ step: 'failed', reason: errorText(e) }),
    );
  }, []);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface p-6 text-fg">
      <div className="mp-rise w-full max-w-sm rounded-dialog border bg-surface-raised p-8 text-center shadow-raised">
        <div className="mb-6 flex items-center justify-center gap-2 text-md font-semibold tracking-tight">
          <LogoTile size={28} />
          {t.appName}
        </div>
        {state.step === 'working' && (
          <div role="status" className="flex flex-col items-center gap-3 text-fg-muted">
            <Spinner size={28} className="text-accent" />
            <p className="text-sm">{t.callbackWorking}</p>
          </div>
        )}
        {state.step === 'done' && (
          <div role="status" className="flex flex-col items-center">
            <span aria-hidden className="mp-pop flex size-12 items-center justify-center rounded-full bg-success-soft text-success-text">
              <Check size={24} strokeWidth={2.5} />
            </span>
            <h1 className="mt-4 text-lg font-semibold">{t.callbackDone}</h1>
            <p className="mt-1 text-sm text-fg-muted">{t.callbackDoneBody}</p>
          </div>
        )}
        {state.step === 'failed' && (
          <div role="alert" className="flex flex-col items-center">
            <span aria-hidden className="flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger-text">
              <CircleAlert size={24} />
            </span>
            <h1 className="mt-4 text-lg font-semibold">{t.callbackFailed}</h1>
            <p className="mt-1 text-sm text-danger-text">{state.reason}</p>
            <p className="mt-3 text-sm text-fg-muted">{t.callbackFailedBody}</p>
          </div>
        )}
      </div>
    </main>
  );
}

// The picked language is read before anything is drawn.
void loadLang().then(() => {
  followSystemTheme();
  document.title = t.appName;
  createRoot(document.getElementById('root')!).render(<Callback />);
});
