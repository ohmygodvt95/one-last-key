// What the page should look like before the app has loaded. Shared by the tiny boot script
// (boot/entry.ts, which runs before first paint) and by the app, so both always agree.
import { type Lang, isLang, matchLang } from '../langs';

/**
 * "This browser was signed in the last time the app looked." A plain flag in localStorage:
 * no email, no token, nothing secret. It only chooses the first picture: the landing page for
 * strangers, a quiet splash for people who are about to see their unlock screen. It can be
 * wrong (session expired, storage cleared, signed in elsewhere); the app corrects the page as
 * soon as it knows, and rewrites the flag.
 */
export const SESSION_HINT_KEY = 'olk.session';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function store(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null; // storage blocked: behave like a first visit
  }
}

export function readSessionHint(s: Store | null = store()): boolean {
  try {
    return s?.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeSessionHint(signedIn: boolean, s: Store | null = store()): void {
  try {
    if (signedIn) s?.setItem(SESSION_HINT_KEY, '1');
    else s?.removeItem(SESSION_HINT_KEY);
  } catch {
    /* a hint only */
  }
}

export type BootView = 'landing' | 'app';

/** The landing page belongs to "/" alone, and only while nothing says this browser has a vault session. */
export function bootView(pathname: string, hinted: boolean): BootView {
  return pathname === '/' && !hinted ? 'landing' : 'app';
}

export const SIGNIN_PATH = '/signin';

/**
 * The sign-in buttons are real forms that GET /signin, so a click before the app has loaded is
 * not lost: the page reloads there and the app starts the sign-in. `?form=1` asks for Keycloak's
 * own form even when the server signs people in with Google.
 */
export function signinIntent(pathname: string, search: string): { viaGoogle: boolean } | null {
  if (pathname !== SIGNIN_PATH) return null;
  return { viaGoogle: new URLSearchParams(search).get('form') !== '1' };
}

function browserLangs(): readonly string[] {
  try {
    return navigator.languages?.length ? navigator.languages : [navigator.language];
  } catch {
    return [];
  }
}

/** The language the person picked, else the first browser language the app has, else Vietnamese. */
export function bootLang(s: Store | null = store(), prefs: readonly string[] = browserLangs()): Lang {
  let saved: string | null = null;
  try {
    saved = s?.getItem('lang') ?? null;
  } catch {
    /* storage blocked */
  }
  return isLang(saved) ? saved : (matchLang(prefs) ?? 'vi');
}

export function bootDark(systemDark: boolean, s: Store | null = store()): boolean {
  let pref: string | null = null;
  try {
    pref = s?.getItem('theme') ?? null;
  } catch {
    /* system */
  }
  return pref === 'dark' || (pref !== 'light' && systemDark);
}
