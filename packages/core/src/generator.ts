import { EFF_WORDS } from './wordlist-eff';

export { EFF_WORDS };

export type CharsetOptions = {
  mode: 'chars';
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
  minDigits: number;
  minSymbols: number;
  avoidAmbiguous: boolean;
  symbolSet: string;
};

export type PassphraseOptions = {
  mode: 'words';
  words: number;
  separator: string;
  capitalize: boolean;
  includeNumber: boolean;
};

export type GeneratorOptions = {
  mode: 'chars' | 'words';
  chars: Omit<CharsetOptions, 'mode'>;
  words: Omit<PassphraseOptions, 'mode'>;
};

export const DEFAULT_SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/~';
export const LENGTH_MIN = 8;
export const LENGTH_MAX = 128;
export const WORDS_MIN = 3;
export const WORDS_MAX = 10;

export const DEFAULT_GENERATOR: GeneratorOptions = {
  mode: 'chars',
  chars: {
    length: 20,
    upper: true,
    lower: true,
    digits: true,
    symbols: true,
    minDigits: 1,
    minSymbols: 1,
    avoidAmbiguous: false,
    symbolSet: DEFAULT_SYMBOLS,
  },
  words: { words: 5, separator: '-', capitalize: false, includeNumber: false },
};

export class GeneratorError extends Error {
  constructor(public code: 'no_classes' | 'length' | 'minimums' | 'no_symbols' | 'words') {
    super(`invalid generator options: ${code}`);
    this.name = 'GeneratorError';
  }
}

/** Uniform integer in [0, max) from crypto.getRandomValues, by rejection sampling. */
export function randomInt(max: number): number {
  if (!Number.isInteger(max) || max < 1 || max > 2 ** 32) throw new RangeError('randomInt: max out of range');
  if (max === 1) return 0;
  const limit = Math.floor(2 ** 32 / max) * max; // values ≥ limit would bias the result
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0]! < limit) return buf[0]! % max;
  }
}

const pick = (s: string) => s[randomInt(s.length)]!;

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const AMBIGUOUS = /[0O1lI]/g;

/** The character pools for the enabled classes (after ambiguity filtering). */
export function charPools(o: Omit<CharsetOptions, 'mode'>) {
  const strip = (s: string) => (o.avoidAmbiguous ? s.replace(AMBIGUOUS, '') : s);
  const symbolSet = [...new Set(o.symbolSet)].filter((c) => !/[A-Za-z0-9\s]/.test(c)).join('');
  return {
    upper: o.upper ? strip('ABCDEFGHIJKLMNOPQRSTUVWXYZ') : '',
    lower: o.lower ? strip('abcdefghijklmnopqrstuvwxyz') : '',
    digits: o.digits ? strip('0123456789') : '',
    symbols: o.symbols ? strip(symbolSet) : '',
  };
}

export function generatePassword(o: Omit<CharsetOptions, 'mode'>): string {
  if (!Number.isInteger(o.length) || o.length < LENGTH_MIN || o.length > LENGTH_MAX) throw new GeneratorError('length');
  if (!o.upper && !o.lower && !o.digits && !o.symbols) throw new GeneratorError('no_classes');
  const pools = charPools(o);
  if (o.symbols && !pools.symbols) throw new GeneratorError('no_symbols');

  // At least one of every enabled class, plus the requested minimums.
  const required: string[] = [];
  if (o.upper) required.push(pick(pools.upper));
  if (o.lower) required.push(pick(pools.lower));
  if (o.digits) for (let i = 0; i < Math.max(1, o.minDigits); i++) required.push(pick(pools.digits));
  if (o.symbols) for (let i = 0; i < Math.max(1, o.minSymbols); i++) required.push(pick(pools.symbols));
  if (required.length > o.length) throw new GeneratorError('minimums');

  const all = pools.upper + pools.lower + pools.digits + pools.symbols;
  const out = required;
  while (out.length < o.length) out.push(pick(all));
  return shuffle(out).join('');
}

export function generatePassphrase(o: Omit<PassphraseOptions, 'mode'>): string {
  if (!Number.isInteger(o.words) || o.words < WORDS_MIN || o.words > WORDS_MAX) throw new GeneratorError('words');
  const words = Array.from({ length: o.words }, () => {
    const w = EFF_WORDS[randomInt(EFF_WORDS.length)]!;
    return o.capitalize ? w.charAt(0).toUpperCase() + w.slice(1) : w;
  });
  if (o.includeNumber) {
    const i = randomInt(words.length);
    words[i] += String(randomInt(10));
  }
  return words.join(o.separator);
}

export function generate(o: GeneratorOptions): string {
  return o.mode === 'words' ? generatePassphrase(o.words) : generatePassword(o.chars);
}

export function estimateEntropyBits(o: GeneratorOptions): number {
  if (o.mode === 'words') {
    const w = o.words;
    return w.words * Math.log2(EFF_WORDS.length) + (w.includeNumber ? Math.log2(10) + Math.log2(w.words) : 0);
  }
  const p = charPools(o.chars);
  const size = p.upper.length + p.lower.length + p.digits.length + p.symbols.length;
  return size > 1 ? o.chars.length * Math.log2(size) : 0;
}
