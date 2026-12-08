// The languages of the app. No imports: the tiny boot script (boot/entry.ts) uses this too.

export const LANGS = ['vi', 'en', 'ja', 'ko', 'es', 'zh'] as const;
export type Lang = (typeof LANGS)[number];

/** Each language in its own words, for the language menus. Chinese is Simplified. */
export const LANG_NAMES: Record<Lang, string> = {
  vi: 'Tiếng Việt',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  es: 'Español',
  zh: '简体中文',
};

export const isLang = (v: unknown): v is Lang => (LANGS as readonly unknown[]).includes(v);

/** The first of the browser's languages the app has ("ko-KR" → ko, "zh-TW" → zh), or null. */
export function matchLang(prefs: readonly string[]): Lang | null {
  for (const p of prefs) {
    const base = p.toLowerCase().split(/[-_]/)[0];
    if (isLang(base)) return base;
  }
  return null;
}
