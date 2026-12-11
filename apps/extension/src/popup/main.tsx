import '../styles.css';
import { TooltipProvider } from '@my-password/ui';
import { createRoot } from 'react-dom/client';
import { loadLang } from '../i18n';
import { followSystemTheme } from '../theme';
import { App } from './App';

// The picked language is read before anything is drawn.
void loadLang().then(() => {
  followSystemTheme();
  createRoot(document.getElementById('root')!).render(
    <TooltipProvider>
      <App />
    </TooltipProvider>,
  );
});
