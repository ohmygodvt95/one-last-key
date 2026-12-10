import { ApiClient } from '@my-password/core';
import { ToastProvider, TooltipProvider } from '@my-password/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { auth, initAuth } from './auth';
import { bootView, readSessionHint, signinIntent } from './boot/hint';
import { loadGtm } from './analytics';
import { loadConfig } from './config';
import { getLang } from './i18n';
import { SessionProvider } from './session';
import { applyTheme, watchSystemTheme } from './theme';

async function start() {
  const root = document.getElementById('root')!;
  // Decided exactly as the boot script did before first paint, so the first render matches the page.
  const initialView = bootView(window.location.pathname, readSessionHint());
  let config;
  try {
    config = await loadConfig();
  } catch (e) {
    // A visitor reading the landing page keeps it; its buttons lead to /signin, which reports the problem.
    if (initialView === 'landing') return;
    root.textContent = `Không tải được cấu hình máy chủ / Cannot load server configuration: ${e instanceof Error ? e.message : e}`;
    return;
  }
  const userManager = initAuth(config);
  if (window.location.pathname === '/silent') {
    // Hidden iframe used by oidc-client-ts for silent sign-in/renewal.
    await userManager.signinSilentCallback();
    return;
  }
  loadGtm(config.gtmId);
  const intent = signinIntent(window.location.pathname, window.location.search);
  if (intent) {
    // A sign-in button was pressed before the app had loaded (its form GETs /signin): start now.
    try {
      await auth.login(intent.viaGoogle);
      return; // leaving for the sign-in page; the splash stays up meanwhile
    } catch {
      window.history.replaceState(null, '', '/'); // Keycloak unreachable: show the page, the button is there to retry
    }
  }
  document.documentElement.classList.remove('no-js'); // normally done by the boot script; not if it failed to load
  applyTheme();
  watchSystemTheme();
  document.documentElement.lang = getLang();
  const api = new ApiClient(config.apiUrl, auth.getToken);
  createRoot(root).render(
    <StrictMode>
      <SessionProvider auth={auth} api={api}>
        <TooltipProvider>
          <ToastProvider>
            <App googleLogin={config.googleLogin} analytics={!!config.gtmId} initialView={initialView} />
          </ToastProvider>
        </TooltipProvider>
      </SessionProvider>
    </StrictMode>,
  );
}

void start();
