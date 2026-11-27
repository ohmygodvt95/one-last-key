// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, it } from 'vitest';

// The apps style themselves with the tokens in theme.css. Hand-written palette
// classes, per-theme colour overrides and arbitrary font sizes do not come back.
const repo = join(import.meta.dirname, '../../..');
const ROOTS = ['apps/web/src', 'apps/extension/src'];
const PALETTE = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const BANNED: [string, RegExp][] = [
  ['Tailwind palette colour (use a token: bg-surface, text-fg-muted, bg-danger-soft …)', new RegExp(`\\b(?:${PALETTE})-\\d{2,3}\\b`)],
  ['numbered accent shade (use bg-accent, text-accent-text, bg-accent-soft, border-accent-border, ring-ring)', /(?<![\w-])(?:bg|text|border|ring|outline|divide|fill|stroke|from|to|via)-accent-\d{2,3}(?![\w-])/],
  ['dark: colour override (tokens already switch with the theme)', /(?<![\w-])dark:(?:[\w-]+:|\[[^\]]+\]:)*(?:bg|text|border|ring|outline|divide|fill|stroke|from|to|via|shadow|placeholder)-/],
  ['bg-white / bg-black (use bg-surface-raised / bg-overlay / bg-surface-inverse)', /(?<![\w-])bg-(?:white|black)(?![\w-])/],
  ['arbitrary font size (use text-2xs, text-ui, text-md or the Tailwind scale)', /(?<![\w-])text-\[\d+(?:px|rem)\]/],
];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    return /\.(tsx?|css)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

it('apps use design tokens instead of hand-written colours', () => {
  const hits: string[] = [];
  for (const root of ROOTS) {
    for (const file of sources(join(repo, root))) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          for (const [why, re] of BANNED) {
            const m = re.exec(line);
            if (m) hits.push(`${relative(repo, file)}:${i + 1}: "${m[0]}" — ${why}`);
          }
        });
    }
  }
  expect(hits).toEqual([]);
});
