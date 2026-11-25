// Finds login, sign-up and username-only forms in a document (including open shadow roots).

export type LoginForm = {
  kind: 'login' | 'signup' | 'username-only';
  username: HTMLInputElement | null;
  /** The field to fill with a saved password (current password). */
  password: HTMLInputElement | null;
  /** Fields that want a new password (sign-up / change password). */
  newPasswords: HTMLInputElement[];
  container: Element | Document | ShadowRoot;
};

type Options = { layout?: boolean };

const TEXTY = new Set(['text', 'email', 'tel', '']);
const USERNAME_HINT = /user|e-?mail|login|logon|account|identifier|phone|mobile|sdt|tài.?khoản|tai.?khoan|đăng.?nhập|dang.?nhap|tên.?đăng|ten.?dang|điện.?thoại/i;
const NOT_USERNAME = /search|query|captcha|otp|code|coupon|promo|^q$/i;

function hints(el: HTMLInputElement): string {
  const label = el.labels?.[0]?.textContent ?? '';
  return [el.name, el.id, el.placeholder, el.getAttribute('aria-label') ?? '', label].join(' ');
}

function isVisible(el: HTMLInputElement, layout: boolean): boolean {
  if (el.type === 'hidden' || el.hidden || el.disabled) return false;
  for (let n: Element | null = el, i = 0; n && i < 12; n = n.parentElement, i++) {
    if ((n as HTMLElement).hidden) return false;
    const st = n.ownerDocument.defaultView?.getComputedStyle(n);
    if (st && (st.display === 'none' || st.visibility === 'hidden')) return false;
  }
  if (layout) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
  }
  return true;
}

function inSearch(el: Element): boolean {
  return !!el.closest('[role="search"]') || (el as HTMLInputElement).type === 'search';
}

/** All inputs under root, descending into open shadow roots, in document order. */
function collectInputs(root: Document | ShadowRoot | Element, out: HTMLInputElement[] = []): HTMLInputElement[] {
  const walker = (root instanceof Document ? root : root.ownerDocument ?? document).createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  for (let n = walker.currentNode as Element | null; n; n = walker.nextNode() as Element | null) {
    if (n instanceof HTMLInputElement) out.push(n);
    const sr = (n as Element).shadowRoot;
    if (sr) collectInputs(sr, out);
  }
  return out;
}

/** The form, or the nearest shadow root / document, that groups an input. */
function groupOf(el: HTMLInputElement): Element | Document | ShadowRoot {
  return el.form ?? (el.getRootNode() as Document | ShadowRoot);
}

function looksLikeUsername(el: HTMLInputElement): boolean {
  const ac = (el.autocomplete || el.getAttribute('autocomplete') || '').toLowerCase();
  if (ac.includes('username') || ac.split(/\s+/).includes('email')) return true;
  const h = hints(el);
  return !NOT_USERNAME.test(el.name) && (el.type === 'email' || USERNAME_HINT.test(h));
}

function pickUsername(candidates: HTMLInputElement[], before: HTMLInputElement | null): HTMLInputElement | null {
  const pool = before ? candidates.filter((c) => c.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING) : candidates;
  if (!pool.length) return null;
  const ac = (c: HTMLInputElement) => (c.getAttribute('autocomplete') || '').toLowerCase();
  return (
    pool.find((c) => ac(c).includes('username')) ??
    pool.find((c) => ac(c).split(/\s+/).includes('email') || c.type === 'email') ??
    [...pool].reverse().find((c) => USERNAME_HINT.test(hints(c))) ??
    pool[pool.length - 1]!
  );
}

export function detectLoginForms(root: Document | ShadowRoot = document, opts: Options = {}): LoginForm[] {
  const layout = opts.layout ?? true;
  const inputs = collectInputs(root).filter((i) => isVisible(i, layout) && !inSearch(i));
  const groups = new Map<Element | Document | ShadowRoot, HTMLInputElement[]>();
  for (const i of inputs) {
    const g = groupOf(i);
    groups.set(g, [...(groups.get(g) ?? []), i]);
  }
  const forms: LoginForm[] = [];
  for (const [container, fields] of groups) {
    const passwords = fields.filter((f) => f.type === 'password');
    const texts = fields.filter((f) => TEXTY.has(f.type) && !NOT_USERNAME.test(f.name) && f.type !== 'password');
    if (!passwords.length) {
      const users = texts.filter(looksLikeUsername);
      if (users.length === 1 && texts.length <= 2) forms.push({ kind: 'username-only', username: users[0]!, password: null, newPasswords: [], container });
      continue;
    }
    const ac = (p: HTMLInputElement) => (p.getAttribute('autocomplete') || '').toLowerCase();
    const explicitNew = passwords.filter((p) => ac(p).includes('new-password'));
    const current = passwords.find((p) => ac(p).includes('current-password'));
    let kind: LoginForm['kind'] = 'login';
    let password: HTMLInputElement | null = passwords[0]!;
    let newPasswords: HTMLInputElement[] = [];
    if (explicitNew.length) {
      kind = 'signup';
      newPasswords = explicitNew;
      password = current ?? (passwords.find((p) => !explicitNew.includes(p)) ?? explicitNew[0]!);
    } else if (passwords.length >= 2) {
      kind = 'signup';
      newPasswords = current ? passwords.filter((p) => p !== current) : passwords;
      password = current ?? passwords[0]!;
    }
    forms.push({ kind, username: pickUsername(texts, password), password, newPasswords, container });
  }
  return forms;
}
