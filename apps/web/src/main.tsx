import './index.css';
import { ApiClient } from '@my-password/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { auth, userManager } from './auth';
import { config } from './config';
import { getLang } from './i18n';
import { SessionProvider } from './session';
import { applyTheme, watchSystemTheme } from './theme';

if (window.location.pathname === '/silent') {
  // Hidden iframe used by oidc-client-ts for silent sign-in/renewal.
  void userManager.signinSilentCallback();
} else {
  applyTheme();
  watchSystemTheme();
  document.documentElement.lang = getLang();
  const api = new ApiClient(config.apiUrl, auth.getToken);
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <SessionProvider auth={auth} api={api}>
        <App />
      </SessionProvider>
    </StrictMode>,
  );
}
