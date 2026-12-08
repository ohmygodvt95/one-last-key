// The in-page icon (closed shadow root) and the menu iframe (extension origin).
// The dark logo tile at 48 px (18 CSS px on a 2.67× screen), inlined: a closed shadow root in someone
// else's page cannot load extension files without making them web-accessible.
import ICON_URL from '@my-password/ui/assets/field-icon.webp?inline';
import { type Box, ICON_SIZE, MENU_MAX_HEIGHT, MENU_WIDTH, iconInset, menuPlacement } from './place';

const ICON_PX = 18;
const Z = '2147483646';
const FRAME_SHADOW = '0 10px 30px rgba(0,0,0,.18), 0 0 0 1px rgba(0,0,0,.08)';

/** Small controls of the site near the field (a show-password eye, a clear button), without walking far. */
function nearbyControls(input: HTMLInputElement, host: HTMLElement): Box[] {
  const out: Box[] = [];
  let scope: Element | null = input.parentElement;
  for (let level = 0; scope && level < 2; level++, scope = scope.parentElement) {
    const found = scope.querySelectorAll('button, [role="button"], a[href], svg, img, i, [tabindex]');
    for (let i = 0; i < found.length && out.length < 24; i++) {
      const el = found[i]!;
      if (el === input || el === host || el.contains(input)) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) out.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });
    }
  }
  return out;
}

export class FieldIcon {
  host: HTMLElement;
  private inset = 4;
  constructor(public input: HTMLInputElement, label: string, onClick: (input: HTMLInputElement) => void) {
    this.host = document.createElement('my-password-icon');
    this.host.setAttribute('data-mp-icon', '');
    Object.assign(this.host.style, { position: 'absolute', zIndex: Z, width: `${ICON_SIZE}px`, height: `${ICON_SIZE}px`, margin: '0', padding: '0', border: '0' });
    const root = this.host.attachShadow({ mode: 'closed' });
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.tabIndex = -1; // the field itself opens the menu with ArrowDown; the page's Tab order stays as it is
    const img = document.createElement('img');
    img.src = ICON_URL;
    img.alt = '';
    img.draggable = false;
    Object.assign(img.style, { all: 'unset', display: 'block', width: `${ICON_PX}px`, height: `${ICON_PX}px` });
    btn.append(img);
    Object.assign(btn.style, { all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', width: `${ICON_SIZE}px`, height: `${ICON_SIZE}px` });
    btn.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the field
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick(this.input);
    });
    root.append(btn);
    document.documentElement.append(this.host);
    this.place(true);
  }
  /** `measure` also looks for a control of the site to stay clear of (done on scans, not on every scroll). */
  place(measure = false) {
    const r = this.input.getBoundingClientRect();
    const visible = r.width > 0 && r.height > 0 && this.input.isConnected;
    this.host.style.display = visible ? 'block' : 'none';
    if (!visible) return;
    if (measure) this.inset = iconInset(r, nearbyControls(this.input, this.host));
    this.host.style.left = `${window.scrollX + r.right - this.inset - ICON_SIZE}px`;
    this.host.style.top = `${window.scrollY + r.top + (r.height - ICON_SIZE) / 2}px`;
  }
  remove() {
    this.host.remove();
  }
}

export class MenuFrame {
  frame: HTMLIFrameElement;
  /** Height the menu asked for; only the frame's own window can change it. */
  private height = 120;
  private onMessage = (e: MessageEvent) => {
    if (e.source !== this.frame.contentWindow || typeof e.data !== 'object' || !e.data) return;
    if (e.data.type !== 'mp-resize') return;
    this.height = Math.max(0, Math.min(Number(e.data.height) || 0, MENU_MAX_HEIGHT));
    this.place();
  };
  constructor(public anchor: HTMLInputElement, src: string, title: string) {
    this.frame = document.createElement('iframe');
    this.frame.setAttribute('data-mp-menu', '');
    this.frame.allow = 'clipboard-write'; // the menu's copy button for a generated password
    this.frame.src = src;
    this.frame.title = title;
    this.frame.tabIndex = -1; // driven by keys forwarded from the field; focus moves in only to type the master password
    Object.assign(this.frame.style, {
      position: 'absolute', zIndex: Z, width: `${MENU_WIDTH}px`, height: `${this.height}px`, border: '0', borderRadius: '12px', margin: '0', padding: '0',
      boxShadow: FRAME_SHADOW, colorScheme: 'normal', background: 'transparent', display: 'block', maxWidth: 'none', maxHeight: 'none',
    });
    window.addEventListener('message', this.onMessage);
    document.documentElement.append(this.frame);
    this.place();
  }
  place() {
    const r = this.anchor.getBoundingClientRect();
    const viewport = { width: document.documentElement.clientWidth || window.innerWidth, height: window.innerHeight };
    const p = menuPlacement({ anchor: r, height: this.height, viewport });
    this.frame.setAttribute('data-mp-side', p.side);
    Object.assign(this.frame.style, { left: `${window.scrollX + p.left}px`, top: `${window.scrollY + p.top}px`, height: `${Math.min(this.height, p.maxHeight)}px` });
  }
  /** Gives the menu the keyboard, so the master password can be typed into it. */
  focus() {
    this.frame.focus();
  }
  /** True while the keyboard is in the menu rather than in the page. */
  hasFocus() {
    let el: Element | null = document.activeElement;
    while (el && el !== this.frame && el.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el === this.frame;
  }
  remove() {
    window.removeEventListener('message', this.onMessage);
    this.frame.remove();
  }
}

export class SaveBarFrame {
  frame: HTMLIFrameElement;
  private onMessage = (e: MessageEvent) => {
    if (e.source !== this.frame.contentWindow || typeof e.data !== 'object' || !e.data) return;
    if (e.data.type === 'mp-resize') this.frame.style.height = `${Math.min(Number(e.data.height) || 0, 440)}px`;
  };
  constructor(src: string, title: string) {
    this.frame = document.createElement('iframe');
    this.frame.setAttribute('data-mp-savebar', '');
    this.frame.src = src;
    this.frame.title = title;
    Object.assign(this.frame.style, {
      position: 'fixed', zIndex: Z, top: '12px', right: '12px', width: '360px', maxWidth: 'calc(100vw - 24px)', height: '150px', maxHeight: 'calc(100vh - 24px)',
      border: '0', borderRadius: '12px', boxShadow: FRAME_SHADOW, colorScheme: 'normal', margin: '0', padding: '0', display: 'block',
    });
    window.addEventListener('message', this.onMessage);
    document.documentElement.append(this.frame);
  }
  remove() {
    window.removeEventListener('message', this.onMessage);
    this.frame.remove();
  }
}
