import { describe, expect, it } from 'vitest';
import { SESSION_HINT_KEY, bootDark, bootLang, bootView, readSessionHint, signinIntent, writeSessionHint } from './hint';

function memory(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}
const broken = {
  getItem: (): string | null => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

describe('session hint', () => {
  it('is a bare flag: set when signed in, removed when signed out', () => {
    const s = memory();
    expect(readSessionHint(s)).toBe(false);
    writeSessionHint(true, s);
    expect([...s.m.entries()]).toEqual([[SESSION_HINT_KEY, '1']]); // no email, no token
    expect(readSessionHint(s)).toBe(true);
    writeSessionHint(false, s);
    expect(s.m.size).toBe(0);
    expect(readSessionHint(s)).toBe(false);
  });

  it('treats anything but its own value, and blocked storage, as "no session"', () => {
    expect(readSessionHint(memory({ [SESSION_HINT_KEY]: 'true' }))).toBe(false);
    expect(readSessionHint(null)).toBe(false);
    expect(readSessionHint(broken)).toBe(false);
    expect(() => writeSessionHint(true, broken)).not.toThrow();
  });
});

describe('bootView', () => {
  it('shows the landing page only at "/" and only without a hint', () => {
    expect(bootView('/', false)).toBe('landing');
    expect(bootView('/', true)).toBe('app');
    for (const path of ['/logins', '/guide', '/settings/security', '/privacy', '/callback', '/silent', '/signin']) {
      expect(bootView(path, false)).toBe('app');
    }
  });
});

describe('signinIntent', () => {
  it('is the /signin route; ?form=1 asks for the plain form', () => {
    expect(signinIntent('/', '')).toBeNull();
    expect(signinIntent('/signin', '')).toEqual({ viaGoogle: true });
    expect(signinIntent('/signin', '?')).toEqual({ viaGoogle: true });
    expect(signinIntent('/signin', '?form=1')).toEqual({ viaGoogle: false });
  });
});

describe('boot preferences', () => {
  it('reads the same keys as the app', () => {
    expect(bootLang(memory(), [])).toBe('vi');
    expect(bootLang(memory({ lang: 'en' }), [])).toBe('en');
    expect(bootLang(memory({ lang: 'ja' }), ['vi-VN'])).toBe('ja');
    expect(bootLang(broken, [])).toBe('vi');
    expect(bootDark(true, memory())).toBe(true);
    expect(bootDark(false, memory())).toBe(false);
    expect(bootDark(false, memory({ theme: 'dark' }))).toBe(true);
    expect(bootDark(true, memory({ theme: 'light' }))).toBe(false);
    expect(bootDark(true, broken)).toBe(true);
  });

  it('without a saved language, takes the first browser language the app has, else Vietnamese', () => {
    expect(bootLang(memory(), ['ko-KR', 'en-US'])).toBe('ko');
    expect(bootLang(memory(), ['fr-FR', 'es-MX'])).toBe('es');
    expect(bootLang(memory(), ['zh-TW'])).toBe('zh');
    expect(bootLang(memory(), ['ja'])).toBe('ja');
    expect(bootLang(memory(), ['fr-FR', 'de'])).toBe('vi');
    expect(bootLang(memory({ lang: 'xx' }), ['en-GB'])).toBe('en');
  });
});
