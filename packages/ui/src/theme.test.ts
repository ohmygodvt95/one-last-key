// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrast } from './contrast';

// WCAG 2.1 contrast for every text/background pair the tokens are meant to be used in.
const css = readFileSync(join(import.meta.dirname, 'theme.css'), 'utf8');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  const body = css.slice(start, css.indexOf('\n}', start));
  return Object.fromEntries([...body.matchAll(/--olk-([a-z-]+):\s*(#[0-9a-f]{6})\s*;/g)].map((m) => [m[1]!, m[2]!]));
}

/** [text token, background token] — all must reach AA for normal text (4.5:1). */
const TEXT_PAIRS: [string, string][] = [
  ...['surface', 'surface-raised', 'surface-sunken', 'surface-hover'].flatMap((bg): [string, string][] => [
    ['text', bg],
    ['text-muted', bg],
    ['text-subtle', bg],
    ['accent-text', bg],
    ['danger-text', bg],
    ['warning-text', bg],
    ['success-text', bg],
  ]),
  ['text-inverse', 'surface-inverse'],
  ['on-primary', 'primary'],
  ['on-primary', 'primary-hover'],
  ['on-accent', 'accent'],
  ['on-accent', 'accent-hover'],
  ['accent-text', 'accent-soft'],
  ['text', 'accent-soft'],
  ['on-danger', 'danger'],
  ['on-danger', 'danger-hover'],
  ['danger-text', 'danger-soft'],
  ['on-warning', 'warning'],
  ['warning-text', 'warning-soft'],
  ['on-success', 'success'],
  ['success-text', 'success-soft'],
];

/** Non-text UI (focus ring against the surfaces it is drawn on): 3:1. */
const UI_PAIRS: [string, string][] = [
  ['ring', 'surface'],
  ['ring', 'surface-raised'],
];

describe.each([
  ['light', ':root'],
  ['dark', '.dark'],
])('theme contrast (%s)', (name, selector) => {
  const t = block(selector);
  it('defines every token as a hex colour', () => {
    for (const k of new Set([...TEXT_PAIRS, ...UI_PAIRS].flat())) expect(t[k], k).toMatch(/^#[0-9a-f]{6}$/);
  });
  it.each(TEXT_PAIRS)('%s on %s is at least 4.5:1', (fg, bg) => {
    const ratio = contrast(t[fg]!, t[bg]!);
    if (process.env.PRINT_CONTRAST) console.log(`${name}\t${fg} on ${bg}\t${ratio.toFixed(2)}`);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
  it.each(UI_PAIRS)('%s on %s is at least 3:1', (fg, bg) => {
    const ratio = contrast(t[fg]!, t[bg]!);
    if (process.env.PRINT_CONTRAST) console.log(`${name}\t${fg} on ${bg}\t${ratio.toFixed(2)}`);
    expect(ratio).toBeGreaterThanOrEqual(3);
  });
});

it('light and dark define the same tokens', () => {
  expect(Object.keys(block('.dark')).sort()).toEqual(Object.keys(block(':root')).sort());
});
