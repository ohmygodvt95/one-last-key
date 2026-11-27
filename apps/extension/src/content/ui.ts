// The in-page icon (closed shadow root) and the menu iframe (extension origin).

const ICON_SVG = `<svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#4f46e5"/><path d="M11 14v-3a5 5 0 0 1 10 0v3" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><rect x="8" y="14" width="16" height="11" rx="2.5" fill="#fff"/><circle cx="16" cy="19.5" r="2" fill="#4f46e5"/></svg>`;
const Z = '2147483646';

export class FieldIcon {
  host: HTMLElement;
  constructor(public input: HTMLInputElement, onClick: (input: HTMLInputElement) => void) {
    this.host = document.createElement('my-password-icon');
    this.host.setAttribute('data-mp-icon', '');
    Object.assign(this.host.style, { position: 'absolute', zIndex: Z, width: '22px', height: '22px', margin: '0', padding: '0', border: '0' });
    const root = this.host.attachShadow({ mode: 'closed' });
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = 'One Last Key';
    btn.setAttribute('aria-label', 'One Last Key');
    btn.innerHTML = ICON_SVG;
    Object.assign(btn.style, { all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '22px', height: '22px' });
    btn.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the field
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick(this.input);
    });
    root.append(btn);
    document.documentElement.append(this.host);
    this.place();
  }
  place() {
    const r = this.input.getBoundingClientRect();
    const visible = r.width > 0 && r.height > 0 && this.input.isConnected;
    this.host.style.display = visible ? 'block' : 'none';
    if (!visible) return;
    this.host.style.left = `${window.scrollX + r.right - 26}px`;
    this.host.style.top = `${window.scrollY + r.top + (r.height - 22) / 2}px`;
  }
  remove() {
    this.host.remove();
  }
}

export class MenuFrame {
  frame: HTMLIFrameElement;
  private onMessage = (e: MessageEvent) => {
    if (e.source !== this.frame.contentWindow || typeof e.data !== 'object' || !e.data) return;
    if (e.data.type === 'mp-resize') this.frame.style.height = `${Math.min(Number(e.data.height) || 0, 360)}px`;
  };
  constructor(public anchor: HTMLInputElement, src: string) {
    this.frame = document.createElement('iframe');
    this.frame.setAttribute('data-mp-menu', '');
    this.frame.src = src;
    this.frame.title = 'One Last Key';
    Object.assign(this.frame.style, {
      position: 'absolute', zIndex: Z, width: '320px', height: '120px', border: '0', borderRadius: '12px',
      boxShadow: '0 10px 30px rgba(0,0,0,.18), 0 0 0 1px rgba(0,0,0,.08)', colorScheme: 'normal', background: 'transparent',
    });
    window.addEventListener('message', this.onMessage);
    document.documentElement.append(this.frame);
    this.place();
  }
  place() {
    const r = this.anchor.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.scrollX + r.left, window.scrollX + window.innerWidth - 328));
    Object.assign(this.frame.style, { left: `${left}px`, top: `${window.scrollY + r.bottom + 4}px` });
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
    if (e.data.type === 'mp-resize') this.frame.style.height = `${Math.min(Number(e.data.height) || 0, 320)}px`;
  };
  constructor(src: string) {
    this.frame = document.createElement('iframe');
    this.frame.setAttribute('data-mp-savebar', '');
    this.frame.src = src;
    this.frame.title = 'One Last Key';
    Object.assign(this.frame.style, {
      position: 'fixed', zIndex: Z, top: '12px', right: '12px', width: '360px', maxWidth: 'calc(100vw - 24px)', height: '150px',
      border: '0', borderRadius: '12px', boxShadow: '0 10px 30px rgba(0,0,0,.18), 0 0 0 1px rgba(0,0,0,.08)', colorScheme: 'normal',
    });
    window.addEventListener('message', this.onMessage);
    document.documentElement.append(this.frame);
  }
  remove() {
    window.removeEventListener('message', this.onMessage);
    this.frame.remove();
  }
}
