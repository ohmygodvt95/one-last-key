import '../styles.css';
import { TooltipProvider } from '@my-password/ui';
import { createRoot } from 'react-dom/client';
import { followSystemTheme } from '../theme';
import { App } from './App';

followSystemTheme();
createRoot(document.getElementById('root')!).render(
  <TooltipProvider>
    <App />
  </TooltipProvider>,
);
