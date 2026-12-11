// The languages of the extension: the browser's UI language, unless one is picked in the popup.

export const LANGS = ['vi', 'en', 'ja', 'ko', 'es', 'zh'] as const;
export type Lang = (typeof LANGS)[number];

export const isLang = (v: unknown): v is Lang => (LANGS as readonly unknown[]).includes(v);

/** The first of the browser's languages the extension has ("ja-JP" → ja, "zh-TW" → zh), else Vietnamese. */
export function pickLang(prefs: readonly string[]): Lang {
  for (const p of prefs) {
    const base = p.toLowerCase().split(/[-_]/)[0];
    if (isLang(base)) return base;
  }
  return 'vi';
}

/** Each language in its own name, for the language menu. */
export const LANG_NAMES: Record<Lang, string> = {
  vi: 'Tiếng Việt',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  es: 'Español',
  zh: '简体中文',
};
