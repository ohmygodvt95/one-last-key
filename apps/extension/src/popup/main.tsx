import '../styles.css';
import { createRoot } from 'react-dom/client';
import { followSystemTheme } from '../theme';
import { App } from './App';

followSystemTheme();
createRoot(document.getElementById('root')!).render(<App />);
