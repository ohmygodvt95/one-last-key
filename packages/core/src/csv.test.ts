import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';

describe('parseCsv', () => {
  it('parses quoted fields with commas, quotes and newlines', () => {
    const text = 'a,b,c\n"x, y","say ""hi""","line1\nline2"\n';
    expect(parseCsv(text)).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'say "hi"', 'line1\nline2'],
    ]);
  });

  it('strips BOM and handles CRLF', () => {
    expect(parseCsv('﻿name,url\r\nGmail,https://g.co\r\n')).toEqual([
      ['name', 'url'],
      ['Gmail', 'https://g.co'],
    ]);
    expect(parseCsv('a\r\n"q\r\nr"\r\n')).toEqual([['a'], ['q\r\nr']]);
  });

  it('keeps empty fields and ignores blank lines', () => {
    expect(parseCsv('a,,c\n,,\n\n')).toEqual([
      ['a', '', 'c'],
      ['', '', ''],
    ]);
  });

  it('handles a last line without newline and unterminated quote', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parseCsv('a\n"open')).toEqual([['a'], ['open']]);
  });
});
