import { pageNote, pickArea } from './areaPick';
import { CaptureWatcher } from './capture';
import { type CardForm, type CardValues, cardCandidates, detectCardForms, pickOption } from './cardDetect';
import { type LoginForm, detectLoginForms } from './detect';
import { setFieldValue, setSelectValue } from './fill';
import { hasOwnPopup, keyIntent } from './keys';
import { detectOtpFields } from './otpDetect';
import { type ProfileForm, detectProfileForms, profileValues } from './profileDetect';
import type { ProfileData } from '@my-password/core';
import { FieldIcon, MenuFrame, SaveBarFrame } from './ui';

type BgReply<T> = { ok: true; data: T } | { ok: false; code: string };
const send = async <T,>(msg: object): Promise<T | null> => {
  try {
    const r = (await chrome.runtime.sendMessage(msg)) as BgReply<T> | undefined;
    return r && r.ok ? r.data : null;
  } catch {
    return null; // extension reloaded or service worker unavailable
  }
};

const APP_NAME = 'One Last Key';
let frameId = 0;
/** True on the web vault itself, where the extension stays out of the way entirely. */
let disabled = true;
let forms: LoginForm[] = [];
let profileForms: ProfileForm[] = [];
let otpFields: HTMLInputElement[] = [];
let cardForms: CardForm[] = [];
const cardFormOf = (el: HTMLInputElement) => cardForms.find((f) => f.fields.has(el));
const profileFormOf = (el: HTMLInputElement) => profileForms.find((f) => f.fields.has(el));
const icons = new Map<HTMLInputElement, FieldIcon>();
let menu: MenuFrame | null = null;
/** Between asking the service worker for a menu and showing it. */
let opening = false;
let bar: SaveBarFrame | null = null;

function showBar(token: string) {
  bar?.remove();
  bar = new SaveBarFrame(chrome.runtime.getURL(`frame.html?frame=${frameId}&token=${encodeURIComponent(token)}&mode=save`), APP_NAME);
}

const watcher = new CaptureWatcher(
  () => forms,
  (c) => {
    void send<{ token: string | null }>({ type: 'cs:capture', username: c.username, password: c.password }).then((r) => r?.token && showBar(r.token));
  },
);

function formOf(input: HTMLInputElement): LoginForm | undefined {
  return forms.find((f) => f.username === input || f.password === input || f.newPasswords.includes(input));
}

/** The focused element, looking inside open shadow roots. */
function deepActiveElement(): Element | null {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
}

function closeMenu() {
  if (!menu) return;
  // The keyboard was in the menu (the master password was typed there): hand it back to the field.
  const back = menu.hasFocus() && menu.anchor.isConnected ? menu.anchor : null;
  menu.remove();
  menu = null;
  back?.focus();
}

/** Which menu a field gets, or null when it is not one of ours. */
function menuMode(input: HTMLInputElement): 'fill' | 'signup' | 'profile' | 'otp' | 'card' | null {
  // A card field is never a login, one-time-code or address field, whatever its type or label suggests.
  if (cardFormOf(input)) return 'card';
  const form = formOf(input);
  if (form) return form.kind === 'signup' && (form.newPasswords.includes(input) || !form.password || form.newPasswords.includes(form.password)) ? 'signup' : 'fill';
  if (otpFields.includes(input)) return 'otp';
  return profileFormOf(input) ? 'profile' : null;
}

async function openMenu(input: HTMLInputElement) {
  const mode = menuMode(input);
  if (!mode || opening) return;
  closeMenu();
  opening = true;
  try {
    const opened = await send<{ token: string }>({ type: 'cs:openMenu', mode, passwordField: input.type === 'password' });
    if (opened) menu = new MenuFrame(input, chrome.runtime.getURL(`frame.html?frame=${frameId}&token=${encodeURIComponent(opened.token)}&mode=${mode}`), APP_NAME);
  } finally {
    opening = false;
  }
}

/** The field the keyboard would open the menu for: the focused one, if we recognised it. */
function focusedField(): HTMLInputElement | null {
  const active = deepActiveElement();
  return active instanceof HTMLInputElement && icons.has(active) ? active : null;
}

function placeAll(measure = false) {
  icons.forEach((i) => i.place(measure));
  menu?.place();
}

async function offerPending(form: LoginForm) {
  if (form.kind !== 'login' || !form.password || form.password.value) return;
  const pending = await send<{ username: string; password: string } | null>({ type: 'cs:pending' });
  if (!pending) return;
  if (form.username && !form.username.value) setFieldValue(form.username, pending.username);
  setFieldValue(form.password, pending.password);
}

function scan() {
  cardForms = detectCardForms(document);
  const cardFields = new Set<Element>(cardForms.flatMap((f) => [...f.fields.keys()]));
  // A masked security code is a password-type field: such a "form" is a checkout, not a login to fill or save.
  forms = detectLoginForms(document).filter((f) => ![f.username, f.password, ...f.newPasswords].some((el) => el && cardFields.has(el)));
  watcher.rescan();
  const wanted = new Set<HTMLInputElement>();
  for (const el of cardFields) if (el instanceof HTMLInputElement) wanted.add(el);
  for (const f of forms) {
    for (const el of [f.username, f.password, ...f.newPasswords]) if (el) wanted.add(el);
    void offerPending(f);
  }
  otpFields = detectOtpFields(document).filter((el) => !wanted.has(el));
  for (const el of otpFields) wanted.add(el);
  profileForms = detectProfileForms(document);
  for (const pf of profileForms) for (const el of [...pf.fields.keys()]) if (cardFields.has(el)) pf.fields.delete(el);
  for (const pf of profileForms) for (const el of pf.fields.keys()) if (el instanceof HTMLInputElement && !wanted.has(el)) wanted.add(el);
  for (const [el, icon] of icons) {
    if (!wanted.has(el) || !el.isConnected) {
      icon.remove();
      icons.delete(el);
    }
  }
  for (const el of wanted) if (!icons.has(el)) icons.set(el, new FieldIcon(el, APP_NAME, (i) => void openMenu(i)));
  placeAll(true);
}

let scanTimer: ReturnType<typeof setTimeout> | null = null;
const scheduleScan = () => {
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = setTimeout(scan, 250);
};

chrome.runtime.onMessage.addListener((msg: { type: string; username?: string; password?: string; target?: 'login' | 'signup' | 'field' }, sender, reply) => {
  // Only the service worker talks to content scripts, and never on the web vault itself.
  if (disabled || sender.id !== chrome.runtime.id || sender.tab) return false;
  if (msg.type === 'fill' && msg.target === 'field') {
    // A generated password into the password field that opened the menu, and nowhere else.
    const anchor = menu?.anchor;
    closeMenu();
    const ok = !!anchor && anchor.isConnected && anchor.type === 'password' && msg.password !== undefined;
    if (ok) setFieldValue(anchor, msg.password!);
    return reply({ filledPassword: ok });
  }
  if (msg.type === 'fill') {
    const anchor = menu?.anchor;
    const form = (anchor && formOf(anchor)) ?? forms[0];
    closeMenu();
    if (!form) return reply({ filledPassword: false });
    if (msg.target === 'signup') {
      for (const p of form.newPasswords) setFieldValue(p, msg.password ?? '');
      return reply({ filledPassword: true });
    }
    if (form.username && msg.username !== undefined) setFieldValue(form.username, msg.username);
    const pw = form.password && !form.newPasswords.includes(form.password) ? form.password : null;
    if (pw && msg.password !== undefined) setFieldValue(pw, msg.password);
    reply({ filledPassword: !!pw });
  } else if (msg.type === 'fillGenerated') {
    // "Generate & fill" (right-click, or the popup generator): the focused field's form, or the field itself.
    // From the popup (`anyForm`) nothing may be focused, so the page's sign-up form is the fallback.
    const active = deepActiveElement();
    const { password: pw, anyForm } = msg as unknown as { password: string; anyForm?: boolean };
    const form = (active instanceof HTMLInputElement ? formOf(active) : undefined) ?? (anyForm ? forms.find((f) => f.newPasswords.length) : undefined);
    let filled = true;
    if (form?.newPasswords.length) for (const p of form.newPasswords) setFieldValue(p, pw);
    else if (active instanceof HTMLInputElement && active.type === 'password') setFieldValue(active, pw);
    else filled = false;
    reply({ filled });
  } else if (msg.type === 'fillOtp') {
    const anchor = menu?.anchor ?? otpFields[0];
    closeMenu();
    if (anchor) setFieldValue(anchor, (msg as unknown as { code: string }).code);
  } else if (msg.type === 'fillProfile') {
    const anchor = menu?.anchor;
    const pf = (anchor && profileFormOf(anchor)) ?? profileForms[0];
    closeMenu();
    if (pf) {
      const values = profileValues((msg as unknown as { profile: ProfileData }).profile);
      for (const [el, kind] of pf.fields) {
        const v = values[kind];
        if (!v) continue;
        if (el instanceof HTMLSelectElement) setSelectValue(el, v);
        else setFieldValue(el, v);
      }
    }
  } else if (msg.type === 'fillCard') {
    // Only into the card form whose field opened the menu (or the page's only card form).
    const anchor = menu?.anchor;
    const cf = (anchor && cardFormOf(anchor)) ?? (cardForms.length === 1 ? cardForms[0] : undefined);
    closeMenu();
    if (cf) {
      const card = (msg as unknown as { card: CardValues }).card;
      for (const [el, kind] of cf.fields) {
        const candidates = cardCandidates(kind, card, el).filter(Boolean);
        if (!candidates.length) continue;
        if (el instanceof HTMLSelectElement) {
          const value = pickOption(el, candidates);
          if (value !== null) setSelectValue(el, value);
        } else setFieldValue(el, candidates[0]!);
      }
      // Leave the focus where the person was, not on the last field written.
      if (anchor?.isConnected) anchor.focus();
    }
  } else if (msg.type === 'closeMenu') {
    closeMenu();
  } else if (msg.type === 'focusMenu') {
    menu?.focus();
  } else if (msg.type === 'closeBar') {
    bar?.remove();
    bar = null;
  } else if (msg.type === 'pickArea') {
    // Asked by the popup ("pick an area" to scan a QR code); only in the top frame.
    if (window !== window.top) return false;
    reply({ ok: true });
    void pickArea(String((msg as unknown as { hint?: string }).hint ?? '')).then(async (rect) => {
      const r = await send<{ message: string | null; ok: boolean }>({ type: 'cs:areaPicked', rect, viewportWidth: window.innerWidth });
      if (r?.message) pageNote(r.message, r.ok ? 'ok' : 'error');
    });
    return false;
  } else if (msg.type === 'openMenu') {
    const target = focusedField() ?? forms[0]?.username ?? forms[0]?.password ?? null;
    if (target) void openMenu(target);
  }
  return false;
});

document.addEventListener('mousedown', (e) => {
  if (menu && e.target !== menu.frame) closeMenu();
}, true);
// Keys do not move focus into the menu: the field keeps it, and the keys that drive the menu go to
// the menu frame through the service worker. The one exception is a locked vault, where the menu asks
// for the focus (`focusMenu`) so the master password is typed inside the extension's own frame. Events made by page scripts are not trusted and are ignored.
window.addEventListener('keydown', (e) => {
  if (disabled) return;
  const field = focusedField();
  const intent = keyIntent(e, { menuOpen: !!menu || opening, onField: !!field, ownPopup: !!field && hasOwnPopup(field) });
  if (intent.do === 'pass') return;
  if (intent.do !== 'close' || intent.consume) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  if (intent.do === 'open') void openMenu(field!);
  else if (intent.do === 'close') closeMenu();
  else if (menu) void send({ type: 'cs:menuKey', key: intent.key });
}, true);
window.addEventListener('scroll', () => placeAll(), { passive: true, capture: true });
window.addEventListener('resize', () => placeAll(true), { passive: true });

void (async () => {
  const hello = await send<{ frameId: number; disabled?: boolean }>({ type: 'cs:hello' });
  if (!hello || hello.disabled) {
    watcher.stop();
    return;
  }
  frameId = hello.frameId;
  disabled = false;
  scan();
  if (window === window.top) {
    const pending = await send<{ token: string | null }>({ type: 'cs:pendingSave' });
    if (pending?.token) showBar(pending.token);
  }
  new MutationObserver(scheduleScan).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'style', 'class', 'hidden'] });
})();
