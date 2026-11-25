import type { ProfileData } from '@my-password/core';

export type ProfileFieldKind =
  | 'fullName' | 'givenName' | 'familyName' | 'email' | 'phone' | 'company'
  | 'address1' | 'address2' | 'streetAddress' | 'city' | 'state' | 'postalCode' | 'country';

export type ProfileForm = { container: Element | Document | ShadowRoot; fields: Map<HTMLInputElement | HTMLSelectElement, ProfileFieldKind> };

const AUTOCOMPLETE: Record<string, ProfileFieldKind> = {
  name: 'fullName', 'given-name': 'givenName', 'family-name': 'familyName', email: 'email',
  tel: 'phone', 'tel-national': 'phone', organization: 'company',
  'address-line1': 'address1', 'address-line2': 'address2', 'street-address': 'streetAddress',
  'address-level2': 'city', 'address-level1': 'state', 'postal-code': 'postalCode', country: 'country', 'country-name': 'country',
};

// Order matters: the first match wins (e.g. "Tỉnh/Thành phố" is a province before it is a city).
const HINTS: [RegExp, ProfileFieldKind][] = [
  [/first.?name|given.?name|fname|\bforename/i, 'givenName'],
  [/last.?name|family.?name|surname|lname/i, 'familyName'],
  [/full.?name|fullname|họ.?(và.?)?tên|ho.?(va.?)?ten|your.?name|^name$|recipient/i, 'fullName'],
  [/e-?mail/i, 'email'],
  [/phone|mobile|\btel\b|sđt|sdt|điện.?thoại|dien.?thoai/i, 'phone'],
  [/company|organi[sz]ation|công.?ty|cong.?ty/i, 'company'],
  [/zip|postal|post.?code|mã.?bưu|ma.?buu/i, 'postalCode'],
  [/country|quốc.?gia|quoc.?gia/i, 'country'],
  [/state|province|region|tỉnh|tinh\b/i, 'state'],
  [/city|town|district|quận|quan\b|huyện|huyen|thành.?phố|thanh.?pho/i, 'city'],
  [/address.?(line)?.?2|addr2|apartment|suite|căn.?hộ/i, 'address2'],
  [/address|addr|street|địa.?chỉ|dia.?chi/i, 'address1'],
];

function describe(el: HTMLInputElement | HTMLSelectElement): string {
  const label = el.labels?.[0]?.textContent ?? '';
  return [label, el.getAttribute('aria-label') ?? '', (el as HTMLInputElement).placeholder ?? '', el.name, el.id].join(' | ');
}

function kindOf(el: HTMLInputElement | HTMLSelectElement): ProfileFieldKind | null {
  const tokens = (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/);
  const ac = tokens.map((t) => AUTOCOMPLETE[t]).find(Boolean);
  if (ac) return ac;
  if (el instanceof HTMLInputElement) {
    if (el.type === 'email') return 'email';
    if (el.type === 'tel') return 'phone';
  }
  const text = describe(el);
  for (const [re, kind] of HINTS) if (re.test(text)) return kind;
  return null;
}

function visible(el: HTMLElement, layout: boolean) {
  if ((el as HTMLInputElement).type === 'hidden' || el.hidden || (el as HTMLInputElement).disabled) return false;
  const st = el.ownerDocument.defaultView?.getComputedStyle(el);
  if (st && (st.display === 'none' || st.visibility === 'hidden')) return false;
  if (layout) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
  }
  return true;
}

function collect(root: Document | ShadowRoot | Element, out: (HTMLInputElement | HTMLSelectElement)[] = []) {
  const w = (root instanceof Document ? root : root.ownerDocument ?? document).createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  for (let n = w.currentNode as Element | null; n; n = w.nextNode() as Element | null) {
    if (n instanceof HTMLInputElement || n instanceof HTMLSelectElement) out.push(n);
    if (n.shadowRoot) collect(n.shadowRoot, out);
  }
  return out;
}

const TEXT_TYPES = new Set(['text', 'email', 'tel', 'search', '']);

/** Forms with at least two recognisable contact/address fields and no password field. */
export function detectProfileForms(root: Document | ShadowRoot = document, opts: { layout?: boolean } = {}): ProfileForm[] {
  const layout = opts.layout ?? true;
  const groups = new Map<Element | Document | ShadowRoot, (HTMLInputElement | HTMLSelectElement)[]>();
  for (const el of collect(root)) {
    if (!visible(el, layout)) continue;
    const g = el.form ?? (el.getRootNode() as Document | ShadowRoot);
    groups.set(g, [...(groups.get(g) ?? []), el]);
  }
  const out: ProfileForm[] = [];
  for (const [container, els] of groups) {
    if (els.some((e) => e instanceof HTMLInputElement && e.type === 'password')) continue;
    const fields = new Map<HTMLInputElement | HTMLSelectElement, ProfileFieldKind>();
    for (const el of els) {
      if (el instanceof HTMLInputElement && !TEXT_TYPES.has(el.type)) continue;
      const k = kindOf(el);
      if (k) fields.set(el, k);
    }
    if (fields.size >= 2) out.push({ container, fields });
  }
  return out;
}

/** Vietnamese order: family name first, given name last ("Nguyễn Văn An" → given "An"). */
export function splitFullName(full: string): { given: string; family: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { given: parts[0] ?? '', family: '' };
  return { given: parts[parts.length - 1]!, family: parts.slice(0, -1).join(' ') };
}

export function profileValues(p: ProfileData): Record<ProfileFieldKind, string> {
  const { given, family } = splitFullName(p.fullName);
  return {
    fullName: p.fullName, givenName: given, familyName: family, email: p.email, phone: p.phone, company: p.company,
    address1: p.address1, address2: p.address2, streetAddress: [p.address1, p.address2].filter(Boolean).join(', '),
    city: p.city, state: p.state, postalCode: p.postalCode, country: p.country,
  };
}
