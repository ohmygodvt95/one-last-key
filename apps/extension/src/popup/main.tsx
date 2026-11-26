import '../styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const dark = window.matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => document.documentElement.classList.toggle('dark', dark.matches);
applyTheme();
dark.addEventListener('change', applyTheme);
document.documentElement.lang = navigator.language.toLowerCase().startsWith('en') ? 'en' : 'vi';

createRoot(document.getElementById('root')!).render(<App />);
