import '../styles.css';
import { TooltipProvider } from '@my-password/ui';
import { createRoot } from 'react-dom/client';
import { loadLang } from '../i18n';
import { followSystemTheme } from '../theme';
import { Menu } from './Menu';
import { SaveBar } from './SaveBar';

// The picked language is read before anything is drawn.
void loadLang().then(() => {
  followSystemTheme();
  const params = new URLSearchParams(location.search);
  // The frame is exactly as large as its content, so a tooltip drawn beside a control would be cut
  // off: in here Tooltip and IconButton keep the browser's own `title`, which is drawn outside the frame.
  createRoot(document.getElementById('root')!).render(
    <TooltipProvider native>
      {params.get('mode') === 'save' ? (
        <SaveBar frameId={Number(params.get('frame') ?? 0)} token={params.get('token') ?? ''} />
      ) : (
        <Menu frameId={Number(params.get('frame') ?? 0)} token={params.get('token') ?? ''} />
      )}
    </TooltipProvider>,
  );
});
