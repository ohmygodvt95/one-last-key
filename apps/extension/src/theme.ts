import { lang } from './i18n';

/** Extension pages and in-page frames follow the system light/dark setting, live, and declare their language. */
export function followSystemTheme(): void {
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = () => document.documentElement.classList.toggle('dark', dark.matches);
  apply();
  dark.addEventListener('change', apply);
  document.documentElement.lang = lang;
}
