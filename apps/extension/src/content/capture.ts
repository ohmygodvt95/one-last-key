import type { LoginForm } from './detect';

export type Captured = { username: string; password: string; kind: 'login' | 'signup' };

/** Watches login and sign-up forms and reports the credentials the user submits:
 * form submit, Enter in a password field, clicking a submit-looking button, or a
 * filled password field disappearing (single-page apps). */
export class CaptureWatcher {
  private forms: LoginForm[] = [];
  private last: { form: LoginForm; values: Captured | null }[] = [];
  private lastReported = '';

  private requireTrusted: boolean;

  constructor(private getForms: () => LoginForm[], private onCapture: (c: Captured) => void, opts: { requireTrusted?: boolean } = {}) {
    this.requireTrusted = opts.requireTrusted ?? true;
    document.addEventListener('submit', this.onSubmit, true);
    document.addEventListener('keydown', this.onKey, true);
    document.addEventListener('click', this.onClick, true);
    document.addEventListener('input', this.onInput, true);
  }

  stop() {
    document.removeEventListener('submit', this.onSubmit, true);
    document.removeEventListener('keydown', this.onKey, true);
    document.removeEventListener('click', this.onClick, true);
    document.removeEventListener('input', this.onInput, true);
  }

  /** Keep the latest values so a vanishing field can still be reported. */
  private onInput = () => {
    this.last = this.last.map((l) => ({ form: l.form, values: this.read(l.form) ?? l.values }));
  };

  private read(f: LoginForm): Captured | null {
    const pwField = f.kind === 'signup' ? f.newPasswords[0] : f.password;
    const password = pwField?.value ?? '';
    if (!password) return null;
    return { username: f.username?.value.trim() ?? '', password, kind: f.kind === 'signup' ? 'signup' : 'login' };
  }

  private report(c: Captured | null) {
    if (!c) return;
    const key = JSON.stringify(c);
    if (key === this.lastReported) return;
    this.lastReported = key;
    this.onCapture(c);
  }

  private formFor(node: EventTarget | null): LoginForm | undefined {
    if (!(node instanceof Node)) return undefined;
    return this.forms.find((f) =>
      // A <form> contains the event target; formless groups match within the same document/shadow root.
      f.container instanceof Element ? f.container.contains(node) : node.getRootNode() === f.container,
    );
  }

  private onSubmit = (e: Event) => {
    if (this.requireTrusted && !e.isTrusted) return; // pages cannot fake a submission
    const f = this.formFor(e.target);
    if (f) this.report(this.read(f));
  };

  private onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || (this.requireTrusted && !e.isTrusted)) return;
    const t = e.composedPath()[0] ?? e.target;
    if (t instanceof HTMLInputElement) {
      const f = this.formFor(t);
      if (f) this.report(this.read(f));
    }
  };

  private onClick = (e: MouseEvent) => {
    if (this.requireTrusted && !e.isTrusted) return;
    const t = (e.composedPath()[0] ?? e.target) as Element | null;
    const btn = t instanceof Element ? t.closest('button, input[type="submit"], input[type="image"], [role="button"]') : null;
    if (!btn) return;
    const f = this.formFor(btn);
    if (f && isSubmitLike(btn, f.container instanceof HTMLFormElement)) this.report(this.read(f));
  };

  /** Call after DOM changes: detects forms and notices filled password fields that vanished. */
  rescan() {
    const prev = this.last;
    this.forms = this.getForms();
    for (const p of prev) {
      const pw = p.form.kind === 'signup' ? p.form.newPasswords[0] : p.form.password;
      const gone = !pw || !pw.isConnected || !this.forms.some((f) => f.password === pw || f.newPasswords.includes(pw));
      if (gone && p.values) this.report(p.values);
    }
    this.last = this.forms.map((form) => ({ form, values: this.read(form) }));
  }
}

const SUBMIT_TEXT = /log.?in|sign.?in|log.?on|submit|continue|next|đăng.?nhập|dang.?nhap|tiếp.?tục|tiep.?tuc|xác.?nhận|gửi|đăng.?ký|sign.?up|register|create|tạo|lưu|save|change|đổi/i;

/** A click that submits: a form's submit button, or a formless button labelled like sign-in. */
function isSubmitLike(btn: Element, inForm: boolean): boolean {
  if (btn instanceof HTMLInputElement) return btn.type === 'submit' || btn.type === 'image';
  if (btn instanceof HTMLButtonElement && inForm && (btn.getAttribute('type') ?? 'submit').toLowerCase() === 'submit') return true;
  const label = [btn.textContent ?? '', btn.getAttribute('aria-label') ?? '', btn.id, btn.getAttribute('name') ?? ''].join(' ');
  return SUBMIT_TEXT.test(label) && !/show|hiện|hide|ẩn|cookie|đồng ý cookie/i.test(label);
}
