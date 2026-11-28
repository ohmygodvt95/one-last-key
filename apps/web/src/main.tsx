import './index.css';
import { ApiClient } from '@my-password/core';
import { ToastProvider, TooltipProvider } from '@my-password/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { auth, initAuth } from './auth';
import { loadConfig } from './config';
import { getLang } from './i18n';
import { SessionProvider } from './session';
import { applyTheme, watchSystemTheme } from './theme';

async function start() {
  const root = document.getElementById('root')!;
  let config;
  try {
    config = await loadConfig();
  } catch (e) {
    root.textContent = `Không tải được cấu hình máy chủ / Cannot load server configuration: ${e instanceof Error ? e.message : e}`;
    return;
  }
  const userManager = initAuth(config);
  if (window.location.pathname === '/silent') {
    // Hidden iframe used by oidc-client-ts for silent sign-in/renewal.
    await userManager.signinSilentCallback();
    return;
  }
  applyTheme();
  watchSystemTheme();
  document.documentElement.lang = getLang();
  const api = new ApiClient(config.apiUrl, auth.getToken);
  createRoot(root).render(
    <StrictMode>
      <SessionProvider auth={auth} api={api}>
        <TooltipProvider>
          <ToastProvider>
            <App googleLogin={config.googleLogin} />
          </ToastProvider>
        </TooltipProvider>
      </SessionProvider>
    </StrictMode>,
  );
}

void start();
