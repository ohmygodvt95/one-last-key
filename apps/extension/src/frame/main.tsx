import '../styles.css';
import { createRoot } from 'react-dom/client';
import { Menu } from './Menu';
import { SaveBar } from './SaveBar';

const dark = window.matchMedia('(prefers-color-scheme: dark)');
document.documentElement.classList.toggle('dark', dark.matches);
const params = new URLSearchParams(location.search);
createRoot(document.getElementById('root')!).render(
  params.get('mode') === 'save' ? (
    <SaveBar frameId={Number(params.get('frame') ?? 0)} token={params.get('token') ?? ''} />
  ) : (
    <Menu frameId={Number(params.get('frame') ?? 0)} token={params.get('token') ?? ''} />
  ),
);
