// Runs as a small classic script in <head>, before anything is painted (the CSP forbids inline
// scripts, so it is a file of its own). It only sets attributes on <html>; index.css uses them to
// show the right piece of the HTML that is already in the page:
//   class "no-js" removed   scripts run here
//   class "dark"            the saved theme, or the system's
//   lang                    the saved language, else the browser's (if the app has it)
//   data-view               "landing" (the static landing page) or "app" (a quiet splash)
// If this file fails to load, the page stays in its no-JS form (the Vietnamese landing page) and
// the app replaces it once it has started.
import { bootDark, bootLang, bootView, readSessionHint } from './hint';

const html = document.documentElement;
html.classList.remove('no-js');
html.classList.toggle('dark', bootDark(window.matchMedia('(prefers-color-scheme: dark)').matches));
html.lang = bootLang();
html.dataset.view = bootView(window.location.pathname, readSessionHint());
