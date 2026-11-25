import '../styles.css';
import { createRoot } from 'react-dom/client';
import { Menu } from './Menu';

const dark = window.matchMedia('(prefers-color-scheme: dark)');
document.documentElement.classList.toggle('dark', dark.matches);
const params = new URLSearchParams(location.search);
createRoot(document.getElementById('root')!).render(
  <Menu frameId={Number(params.get('frame') ?? 0)} token={params.get('token') ?? ''} />,
);
