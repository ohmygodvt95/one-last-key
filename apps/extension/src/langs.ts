// The languages of the extension, picked from the browser's UI language.

export const LANGS = ['vi', 'en', 'ja', 'ko', 'es', 'zh'] as const;
export type Lang = (typeof LANGS)[number];

const isLang = (v: unknown): v is Lang => (LANGS as readonly unknown[]).includes(v);

/** The first of the browser's languages the extension has ("ja-JP" → ja, "zh-TW" → zh), else Vietnamese. */
export function pickLang(prefs: readonly string[]): Lang {
  for (const p of prefs) {
    const base = p.toLowerCase().split(/[-_]/)[0];
    if (isLang(base)) return base;
  }
  return 'vi';
}
