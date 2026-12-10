import type { TourLabels, TourStep } from '../components/ui';
import type { Dict } from '../i18n';
import { GuideText } from './GuideView';

/**
 * The guided tour of the vault. Each step points at an element marked `data-tour="…"` in the real
 * UI; where a step lists two targets, the second is what stands in for the first on a narrow
 * screen (the sidebar is a drawer there, so its steps point at the button that opens it, and the
 * account menu is the icon in the header). The list step is left out where there is no list
 * (Settings, the guide, an item open on a phone); any other step whose targets are all off screen
 * is shown centred.
 *
 * To add a step: add its words to `tour.steps` in guide/content.ts (both languages), mark the
 * element with `data-tour`, and add it here.
 */
export function tourSteps(t: Dict): TourStep[] {
  const s = t.tour.steps;
  const step = (id: keyof typeof s, rest: Omit<TourStep, 'id' | 'title' | 'body'> = {}): TourStep => ({ id, title: s[id].title, body: <GuideText text={s[id].body} />, ...rest });
  return [
    step('welcome'),
    step('nav', { target: ['[data-tour="nav"]', '[data-tour="nav-toggle"]'], side: 'right', padding: 0 }),
    step('add', { target: '[data-tour="add"]' }),
    step('search', { target: '[data-tour="search"]' }),
    step('list', { target: '[data-tour="list"]', side: 'right', padding: 0, optional: true }),
    step('health', { target: ['[data-tour="health"]', '[data-tour="nav-toggle"]'], side: 'right' }),
    step('authenticator', { target: ['[data-tour="authenticator"]', '[data-tour="nav-toggle"]'], side: 'right' }),
    step('account', { target: '[data-tour="account"]', side: 'right' }),
    step('guide', { target: ['[data-tour="guide"]', '[data-tour="account"]'], side: 'right' }),
  ];
}

export const tourLabels = (t: Dict): TourLabels => ({ back: t.tour.back, next: t.tour.next, done: t.tour.done, skip: t.tour.skip, step: t.tour.step });

/** Nothing that takes the keyboard or covers the page is open: the tour may start. */
export const pageIsClear = () => document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"]') === null;
