import { afterEach, describe, expect, it } from 'vitest';
import { loadGtm } from './analytics';

type W = Window & { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void };
afterEach(() => {
  document.querySelectorAll('script[data-gtm]').forEach((s) => s.remove());
  delete (window as W).dataLayer;
  delete (window as W).gtag;
});

describe('loadGtm', () => {
  it('starts the data layer and loads the container once', () => {
    loadGtm('GTM-KPVFPK8Z');
    loadGtm('GTM-KPVFPK8Z');
    const scripts = document.querySelectorAll<HTMLScriptElement>('script[data-gtm]');
    expect(scripts).toHaveLength(1);
    expect(scripts[0]!.src).toBe('https://www.googletagmanager.com/gtm.js?id=GTM-KPVFPK8Z');
    expect(scripts[0]!.async).toBe(true);
    const w = window as W;
    expect(w.dataLayer![0]).toMatchObject({ event: 'gtm.js' });
    expect(Array.from(w.dataLayer![1] as ArrayLike<unknown>)[0]).toBe('js');
    w.gtag!('event', 'x');
    expect(Array.from(w.dataLayer!.at(-1) as ArrayLike<unknown>)).toEqual(['event', 'x']);
  });

  it('does nothing without a container, or with something that is not one', () => {
    loadGtm(null);
    loadGtm('"><img src=x>');
    expect(document.querySelectorAll('script[data-gtm]')).toHaveLength(0);
    expect((window as W).dataLayer).toBeUndefined();
  });
});
