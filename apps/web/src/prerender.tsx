// The parts of the page that are written into index.html when the app is built (and by the dev
// server on every request): the landing page in every language, and the splash. They are the real
// components rendered to a string, so the static page cannot drift from the app.
// Used by vite.config.ts; never part of the browser bundle.
import { TooltipProvider } from '@my-password/ui';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { type Lang, setRenderLang } from './i18n';
import { LANGS } from './langs';
import { Landing } from './screens/Landing';
import { Splash } from './screens/StatusScreens';

function block(name: string, lang: Lang, node: ReactNode): string {
  setRenderLang(lang);
  return `<div data-static="${name}" lang="${lang}">${renderToStaticMarkup(<TooltipProvider>{node}</TooltipProvider>)}</div>`;
}

/** The children of #root. index.css decides which block shows, from attributes the boot script sets on <html>. */
export function renderStatic(): string {
  return LANGS.map((l) => block('landing', l, <Landing />)).join('') + block('splash', 'vi', <Splash />);
}
