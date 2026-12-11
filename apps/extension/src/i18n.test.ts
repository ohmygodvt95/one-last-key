import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { lang, langPref, loadLang, saveLangPref, t } from './i18n';
import { pickLang } from './langs';
import { installFakeChrome } from './test/fakeChrome';
import { ja } from './locales/ja';

const browserLang = pickLang([navigator.language]);

describe('the language picked in the extension', () => {
  beforeEach(() => {
    installFakeChrome();
  });
  afterEach(async () => {
    await saveLangPref('auto');
    await loadLang();
  });

  it('follows the browser until one is picked', async () => {
    expect(await langPref()).toBe('auto');
    expect(await loadLang()).toBe(browserLang);
    expect(lang).toBe(browserLang);
  });

  it('keeps the picked language on this device, and every screen reads it through t', async () => {
    await saveLangPref('ja');
    expect(await langPref()).toBe('ja');
    expect(await loadLang()).toBe('ja');
    expect(lang).toBe('ja');
    expect(t.lock).toBe(ja.lock);

    await saveLangPref('auto');
    expect(await loadLang()).toBe(browserLang);
  });

  it('ignores a stored value it does not know', async () => {
    await chrome.storage.local.set({ lang: 'xx' });
    expect(await langPref()).toBe('auto');
    expect(await loadLang()).toBe(browserLang);
  });
});
