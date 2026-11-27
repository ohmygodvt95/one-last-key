import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Highlight, excerpt, matchRanges } from './highlight';

const cut = (text: string, q: string) => matchRanges(text, q).map(([a, b]) => text.slice(a, b));

describe('matchRanges', () => {
  it('ignores case and Vietnamese diacritics, returning the text as written', () => {
    expect(cut('Mật Khẩu Ngân Hàng', 'mat khau')).toEqual(['Mật Khẩu']);
    expect(cut('Đà Nẵng – đường Điện Biên', 'd')).toEqual(['Đ', 'đ', 'Đ']);
    expect(cut('GitHub', 'HUB')).toEqual(['Hub']);
  });

  it('finds every occurrence and merges none that are apart', () => {
    expect(matchRanges('ana banana', 'ana')).toEqual([
      [0, 3],
      [5, 8],
    ]);
  });

  it('keeps positions right when the text itself is decomposed (NFD)', () => {
    const nfd = 'Mật khẩu'.normalize('NFD');
    expect(cut(nfd, 'mat').map((s) => s.normalize('NFC'))).toEqual(['Mật']);
    expect(cut(nfd, 'khau').map((s) => s.normalize('NFC'))).toEqual(['khẩu']);
  });

  it('handles characters outside the BMP', () => {
    expect(cut('🔐 két sắt 🔐', 'ket sat')).toEqual(['két sắt']);
  });

  it('no query, blank query or no hit → nothing', () => {
    expect(matchRanges('abc', '')).toEqual([]);
    expect(matchRanges('abc', '   ')).toEqual([]);
    expect(matchRanges('abc', 'x')).toEqual([]);
    expect(matchRanges('', 'x')).toEqual([]);
  });
});

describe('excerpt', () => {
  it('returns short text whole, on one line', () => {
    expect(excerpt('dòng 1\ndòng 2', 'dong 2')).toBe('dòng 1 dòng 2');
  });
  it('starts near the match in long text and still contains it', () => {
    const text = `${'lorem ipsum '.repeat(20)}mã khôi phục 1234 ${'dolor sit '.repeat(20)}`;
    const e = excerpt(text, 'khoi phuc');
    expect(e.startsWith('…')).toBe(true);
    expect(e.endsWith('…')).toBe(true);
    expect(e).toContain('mã khôi phục 1234');
    expect(e.length).toBeLessThan(100);
  });
});

describe('Highlight', () => {
  it('wraps only the matching parts in <mark> and keeps the text intact', () => {
    const { container } = render(<Highlight text="Ngân hàng Vietcombank" query="ngan" />);
    expect(container.textContent).toBe('Ngân hàng Vietcombank');
    expect([...container.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['Ngân']);
  });
  it('renders plain text without a query', () => {
    const { container } = render(<Highlight text="GitHub" query="" />);
    expect(container.querySelector('mark')).toBeNull();
    expect(container.textContent).toBe('GitHub');
  });
});
