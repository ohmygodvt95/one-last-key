import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GENERATOR,
  EFF_WORDS,
  GeneratorError,
  clampGeneratorOptions,
  estimateEntropyBits,
  generate,
  generatePassphrase,
  generatePassword,
  randomInt,
} from './generator';

const chars = (over: Partial<typeof DEFAULT_GENERATOR.chars> = {}) => ({ ...DEFAULT_GENERATOR.chars, ...over });
const words = (over: Partial<typeof DEFAULT_GENERATOR.words> = {}) => ({ ...DEFAULT_GENERATOR.words, ...over });
const times = (n: number, f: () => void) => Array.from({ length: n }).forEach(f);

describe('generator', () => {
  it('wordlist has 7776 unique sorted words', () => {
    expect(EFF_WORDS).toHaveLength(7776);
    expect(new Set(EFF_WORDS).size).toBe(7776);
    expect(EFF_WORDS[0]).toBe('abacus');
    expect(EFF_WORDS[7775]).toBe('zoom');
    expect([...EFF_WORDS].sort()).toEqual([...EFF_WORDS]);
  });

  it('defaults match the spec', () => {
    expect(DEFAULT_GENERATOR.mode).toBe('chars');
    expect(DEFAULT_GENERATOR.chars).toMatchObject({ length: 20, upper: true, lower: true, digits: true, symbols: true });
    expect(DEFAULT_GENERATOR.words).toMatchObject({ words: 5, separator: '-' });
  });

  it('default password has length 20 and every enabled class', () => {
    times(100, () => {
      const p = generatePassword(chars());
      expect(p).toHaveLength(20);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/[0-9]/);
      expect(p).toMatch(/[^A-Za-z0-9]/);
    });
  });

  it('respects length bounds and classes', () => {
    expect(generatePassword(chars({ length: 8 }))).toHaveLength(8);
    expect(generatePassword(chars({ length: 128 }))).toHaveLength(128);
    times(50, () => expect(generatePassword(chars({ upper: false, lower: false, symbols: false, minSymbols: 0 }))).toMatch(/^[0-9]{20}$/));
    times(50, () => expect(generatePassword(chars({ digits: false, symbols: false, minDigits: 0, minSymbols: 0 }))).toMatch(/^[A-Za-z]{20}$/));
  });

  it('meets minimum digits and symbols', () => {
    times(200, () => {
      // 1 upper + 1 lower + 4 digits + 4 symbols fills length 10 exactly.
      const p = generatePassword(chars({ length: 10, minDigits: 4, minSymbols: 4 }));
      expect(p.replace(/[^0-9]/g, '')).toHaveLength(4);
      expect(p.replace(/[A-Za-z0-9]/g, '')).toHaveLength(4);
      expect(generatePassword(chars({ length: 20, minDigits: 6 })).replace(/[^0-9]/g, '').length).toBeGreaterThanOrEqual(6);
    });
  });

  it('avoids ambiguous characters', () => {
    times(200, () => expect(generatePassword(chars({ length: 64, avoidAmbiguous: true }))).not.toMatch(/[0O1lI]/));
  });

  it('uses custom symbol set', () => {
    times(50, () => {
      const p = generatePassword(chars({ symbolSet: '#!', minSymbols: 3 }));
      expect(p.replace(/[A-Za-z0-9]/g, '')).toMatch(/^[#!]+$/);
    });
  });

  it('rejects impossible options', () => {
    expect(() => generatePassword(chars({ upper: false, lower: false, digits: false, symbols: false }))).toThrow(GeneratorError);
    expect(() => generatePassword(chars({ length: 8, minDigits: 5, minSymbols: 5 }))).toThrow(GeneratorError);
    expect(() => generatePassword(chars({ length: 8, minDigits: 4, minSymbols: 4 }))).toThrow(GeneratorError); // + upper + lower = 10
    expect(() => generatePassword(chars({ length: 7 }))).toThrow(GeneratorError);
    expect(() => generatePassword(chars({ length: 129 }))).toThrow(GeneratorError);
    expect(() => generatePassword(chars({ symbolSet: '' }))).toThrow(GeneratorError);
    expect(() => generatePassword(chars({ symbolSet: 'abc' }))).toThrow(GeneratorError); // only letters → no symbols left
    // A disabled class's minimum is ignored.
    expect(generatePassword(chars({ length: 8, digits: false, minDigits: 8, minSymbols: 2 }))).toHaveLength(8);
  });

  it('randomInt is roughly uniform', () => {
    const counts = new Array(6).fill(0);
    times(60_000, () => counts[randomInt(6)]++);
    for (const c of counts) expect(Math.abs(c - 10_000)).toBeLessThan(500);
  });

  it('randomInt rejects bad max', () => {
    expect(() => randomInt(0)).toThrow();
    expect(() => randomInt(2 ** 32 + 1)).toThrow();
    expect(randomInt(1)).toBe(0);
  });

  it('passphrase has N words from the list with separator', () => {
    const list = new Set(EFF_WORDS);
    times(50, () => {
      const p = generatePassphrase(words({ words: 6, separator: '.', capitalize: false, includeNumber: false }));
      const parts = p.split('.');
      expect(parts).toHaveLength(6);
      for (const w of parts) expect(list.has(w)).toBe(true);
    });
    expect(() => generatePassphrase(words({ words: 2 }))).toThrow(GeneratorError);
    expect(() => generatePassphrase(words({ words: 11 }))).toThrow(GeneratorError);
  });

  it('passphrase capitalize and number', () => {
    times(50, () => {
      const p = generatePassphrase(words({ words: 4, separator: ' ', capitalize: true, includeNumber: true }));
      const parts = p.split(' ');
      expect(parts).toHaveLength(4);
      for (const w of parts) expect(w).toMatch(/^[A-Z][a-z-]*[0-9]?$/);
      expect(p.replace(/[^0-9]/g, '')).toHaveLength(1);
    });
  });

  it('generate dispatches on mode', () => {
    expect(generate({ ...DEFAULT_GENERATOR, mode: 'words' }).split('-')).toHaveLength(5);
    expect(generate(DEFAULT_GENERATOR)).toHaveLength(20);
  });

  it('clampGeneratorOptions makes any options generatable', () => {
    const c = (over: Partial<typeof DEFAULT_GENERATOR.chars>) => clampGeneratorOptions({ ...DEFAULT_GENERATOR, chars: chars(over) }).chars;
    expect(c({ length: 3 }).length).toBe(8);
    expect(c({ length: 500 }).length).toBe(128);
    expect(c({ length: 12.7 }).length).toBe(12);
    expect(c({ upper: false, lower: false, digits: false, symbols: false })).toMatchObject({ lower: true });
    // 1 upper + 1 lower leave 6 for digits+symbols at length 8.
    const m = c({ length: 8, minDigits: 10, minSymbols: 10 });
    expect(m.minDigits + m.minSymbols).toBe(6);
    expect(() => generatePassword(m)).not.toThrow();
    expect(c({ minDigits: -3 }).minDigits).toBe(0);
    expect(c({ symbolSet: '' }).symbolSet).toBe(DEFAULT_GENERATOR.chars.symbolSet);
    const w = (n: number) => clampGeneratorOptions({ ...DEFAULT_GENERATOR, words: words({ words: n }) }).words.words;
    expect([w(1), w(99)]).toEqual([3, 10]);
    for (let i = 0; i < 200; i++) {
      const random = { length: randomInt(200), upper: !!randomInt(2), lower: !!randomInt(2), digits: !!randomInt(2), symbols: !!randomInt(2), minDigits: randomInt(150), minSymbols: randomInt(150) };
      expect(() => generatePassword(c(random))).not.toThrow();
    }
  });

  it('entropy estimate', () => {
    expect(estimateEntropyBits(DEFAULT_GENERATOR)).toBeGreaterThanOrEqual(120);
    const five = estimateEntropyBits({ ...DEFAULT_GENERATOR, mode: 'words', words: words({ includeNumber: false }) });
    expect(five).toBeCloseTo(5 * Math.log2(7776), 1);
  });
});
