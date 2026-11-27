import { cx } from '../components/ui';
import { fold } from './filters';

export type Range = readonly [start: number, end: number];

/**
 * Where `query` occurs in `text`, ignoring case and diacritics (Vietnamese included: "mat khau"
 * finds "Mật khẩu"). Ranges index the original string, so they can be highlighted as written.
 */
export function matchRanges(text: string, query: string): Range[] {
  const q = fold(query.trim());
  if (!q || !text) return [];
  // Fold code point by code point, remembering which original slice each folded char came from.
  let folded = '';
  const from: number[] = [];
  const to: number[] = [];
  let i = 0;
  for (const cp of text) {
    const f = fold(cp);
    for (let k = 0; k < f.length; k++) {
      from.push(i);
      to.push(i + cp.length);
    }
    folded += f;
    i += cp.length;
  }
  const out: [number, number][] = [];
  for (let at = folded.indexOf(q); at !== -1; at = folded.indexOf(q, at + q.length)) {
    let end = to[at + q.length - 1]!;
    // Combining marks that follow the last matched letter belong to it.
    const next = at + q.length < from.length ? from[at + q.length]! : text.length;
    if (next > end && fold(text.slice(end, next)) === '') end = next;
    const last = out[out.length - 1];
    if (last && last[1] >= from[at]!) last[1] = end;
    else out.push([from[at]!, end]);
  }
  return out;
}

/** A one-line excerpt of `text` around the first match, for showing where a search hit. */
export function excerpt(text: string, query: string, before = 18, max = 90): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const [first] = matchRanges(flat, query);
  if (!first || first[0] <= before) return flat.length > max ? `${flat.slice(0, max).trimEnd()}…` : flat;
  const start = flat.lastIndexOf(' ', first[0] - before) + 1 || first[0] - before;
  const cut = flat.slice(start, start + max);
  return `…${cut.trimEnd()}${start + max < flat.length ? '…' : ''}`;
}

/** `text` with the parts matching `query` emphasised. */
export function Highlight({ text, query, className }: { text: string; query: string; className?: string }) {
  const ranges = matchRanges(text, query);
  if (ranges.length === 0) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let pos = 0;
  ranges.forEach(([a, b], n) => {
    if (a > pos) parts.push(text.slice(pos, a));
    parts.push(
      <mark key={n} className={cx('rounded-sm bg-accent/25 font-semibold text-fg', className)}>
        {text.slice(a, b)}
      </mark>,
    );
    pos = b;
  });
  if (pos < text.length) parts.push(text.slice(pos));
  return <>{parts}</>;
}
