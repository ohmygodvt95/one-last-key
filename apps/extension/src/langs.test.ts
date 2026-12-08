import { describe, expect, it } from 'vitest';
import { pickLang } from './langs';

describe('pickLang', () => {
  it('takes the first browser language the extension has', () => {
    expect(pickLang(['ja-JP'])).toBe('ja');
    expect(pickLang(['ko'])).toBe('ko');
    expect(pickLang(['es-419'])).toBe('es');
    expect(pickLang(['zh-CN'])).toBe('zh');
    expect(pickLang(['zh_TW'])).toBe('zh');
    expect(pickLang(['en-US'])).toBe('en');
    expect(pickLang(['fr-FR', 'en-GB'])).toBe('en');
  });

  it('falls back to Vietnamese', () => {
    expect(pickLang(['fr-FR'])).toBe('vi');
    expect(pickLang([])).toBe('vi');
  });
});
