// Finds payment-card fields (autocomplete cc-*, or unmistakable names) and works out what to put in each.

export type CardFieldKind = 'name' | 'number' | 'exp' | 'expMonth' | 'expYear' | 'csc';
export type CardField = HTMLInputElement | HTMLSelectElement;
export type CardForm = { container: Element | Document | ShadowRoot; fields: Map<CardField, CardFieldKind> };
/** What the service worker sends for a fill: digits, "MM", "YYYY". */
export type CardValues = { cardholder: string; number: string; expMonth: string; expYear: string; cvv: string };

const AUTOCOMPLETE: Record<string, CardFieldKind> = {
  'cc-name': 'name', 'cc-number': 'number', 'cc-exp': 'exp', 'cc-exp-month': 'expMonth', 'cc-exp-year': 'expYear', 'cc-csc': 'csc',
};

// Only wording that means a payment card; the first match wins.
const HINTS: [RegExp, CardFieldKind][] = [
  [/card.?number|cardnum|cc.?num(ber)?\b|số.?thẻ|so.?the\b/i, 'number'],
  [/\b(cvc|cvv|csc|cvn)2?\b|card.?(security|verification).?code|mã.?bảo.?mật.?thẻ/i, 'csc'],
  [/(exp\w*|cc).?(month|mm)\b|tháng.?hết.?hạn/i, 'expMonth'],
  [/(exp\w*|cc).?(year|yy(yy)?)\b|năm.?hết.?hạn/i, 'expYear'],
  [/card.?exp|cc.?exp|expir(y|ation)|exp.?date|ngày.?hết.?hạn|mm\s*\/\s*yy/i, 'exp'],
  [/card.?holder|name.?on.?card|cc.?name|card.?name|chủ.?thẻ|chu.?the\b|tên.?(in.?)?trên.?thẻ/i, 'name'],
];

function describe(el: CardField): string {
  const label = el.labels?.[0]?.textContent ?? '';
  return [label, el.getAttribute('aria-label') ?? '', (el as HTMLInputElement).placeholder ?? '', el.name, el.id]
    .join(' | ')
    .replace(/([a-z])([A-Z])/g, '$1 $2') // cardExpiry → card Expiry
    .replace(/[_-]/g, ' ');
}

function kindOf(el: CardField): CardFieldKind | null {
  const tokens = (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/);
  const ac = tokens.map((t) => AUTOCOMPLETE[t]).find(Boolean);
  if (ac) return ac;
  // An explicit autocomplete for something else (name, tel, one-time-code…) is believed.
  if (tokens.some((t) => t && !['off', 'on', 'nope', 'false'].includes(t) && !t.startsWith('section-'))) return null;
  const text = describe(el);
  for (const [re, kind] of HINTS) if (re.test(text)) return kind;
  return null;
}

function visible(el: HTMLElement, layout: boolean) {
  if ((el as HTMLInputElement).type === 'hidden' || el.hidden || (el as HTMLInputElement).disabled || (el as HTMLInputElement).readOnly) return false;
  const st = el.ownerDocument.defaultView?.getComputedStyle(el);
  if (st && (st.display === 'none' || st.visibility === 'hidden')) return false;
  if (layout) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
  }
  return true;
}

function collect(root: Document | ShadowRoot | Element, out: CardField[] = []) {
  const w = (root instanceof Document ? root : root.ownerDocument ?? document).createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  for (let n = w.currentNode as Element | null; n; n = w.nextNode() as Element | null) {
    if (n instanceof HTMLInputElement || n instanceof HTMLSelectElement) out.push(n);
    if (n.shadowRoot) collect(n.shadowRoot, out);
  }
  return out;
}

// The security code is often a password-type field so that it is masked.
const INPUT_TYPES = new Set(['text', 'tel', 'number', 'password', 'month', '']);

/** Groups of card fields. A group counts only when it has a card-number field, or at least two card fields. */
export function detectCardForms(root: Document | ShadowRoot = document, opts: { layout?: boolean } = {}): CardForm[] {
  const layout = opts.layout ?? true;
  const groups = new Map<Element | Document | ShadowRoot, CardField[]>();
  for (const el of collect(root)) {
    if (!visible(el, layout)) continue;
    const g = el.form ?? (el.getRootNode() as Document | ShadowRoot);
    groups.set(g, [...(groups.get(g) ?? []), el]);
  }
  const out: CardForm[] = [];
  for (const [container, els] of groups) {
    const fields = new Map<CardField, CardFieldKind>();
    for (const el of els) {
      if (el instanceof HTMLInputElement && !INPUT_TYPES.has(el.type)) continue;
      const k = kindOf(el);
      if (k) fields.set(el, k);
    }
    if ([...fields.values()].includes('number') || fields.size >= 2) out.push({ container, fields });
  }
  return out;
}

/**
 * The spellings a field may want, most likely first. An <input> takes the first; a <select>
 * takes the first one that is among its options.
 */
export function cardCandidates(kind: CardFieldKind, card: CardValues, el: CardField): string[] {
  const max = el instanceof HTMLInputElement && el.maxLength > 0 ? el.maxLength : Infinity;
  const hint = el instanceof HTMLInputElement ? `${el.placeholder} ${el.getAttribute('pattern') ?? ''}`.toLowerCase() : '';
  const mm = card.expMonth;
  const yyyy = card.expYear;
  const yy = yyyy.slice(-2);
  switch (kind) {
    case 'name':
      return [card.cardholder];
    case 'number':
      return [card.number];
    case 'csc':
      return [card.cvv];
    case 'expMonth':
      return mm ? [mm, String(Number(mm))] : [];
    case 'expYear':
      if (!yyyy) return [];
      return max <= 2 || /(^|[^y])yy([^y]|$)/.test(hint) ? [yy, yyyy] : [yyyy, yy];
    case 'exp': {
      if (!mm || !yyyy) return [];
      if (el instanceof HTMLInputElement && el.type === 'month') return [`${yyyy}-${mm}`];
      const sep = max === 4 || max === 6 ? '' : hint.includes(' / ') ? ' / ' : '/';
      const long = max === 6 || /y{4}/.test(hint) || (max >= 7 && max !== Infinity && !hint.includes('yy'));
      const short = `${mm}${sep}${yy}`;
      const full = `${mm}${sep}${yyyy}`;
      return long ? [full, short] : [short, full];
    }
  }
}

const norm = (s: string) => s.trim().toLowerCase();

/** The option of a month/year <select> for one of the candidates: by value, by text, or text that starts with it ("03 - March"). */
export function pickOption(select: HTMLSelectElement, candidates: string[]): string | null {
  const opts = [...select.options];
  for (const c of candidates) {
    if (!c) continue;
    const hit = opts.find((o) => norm(o.value) === c || norm(o.text) === c) ?? opts.find((o) => new RegExp(`^${c}\\D`).test(norm(o.text)));
    if (hit) return hit.value;
  }
  return null;
}
