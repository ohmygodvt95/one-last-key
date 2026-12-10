// "Pick an area" for scanning a QR code: a full-page layer where the person drags a box.
// Closed shadow root and inline styles, so the page can neither read nor restyle it.

export type Box = { x: number; y: number; width: number; height: number };
const Z = '2147483647';
const MIN = 12;

/** Normalised box between two points, in viewport CSS pixels. */
export function boxBetween(a: { x: number; y: number }, b: { x: number; y: number }): Box {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/**
 * Lets the person drag a box over the page; resolves with it, or null on Escape or a click without
 * dragging. The layer is gone (and painted away) before it resolves, so a screenshot shows the page only.
 */
export function pickArea(hint: string): Promise<Box | null> {
  return new Promise((resolve) => {
    const host = document.createElement('my-password-area');
    Object.assign(host.style, { all: 'initial', position: 'fixed', inset: '0', zIndex: Z });
    const root = host.attachShadow({ mode: 'closed' });
    const layer = document.createElement('div');
    Object.assign(layer.style, { position: 'fixed', inset: '0', cursor: 'crosshair', background: 'rgba(15,23,42,.35)', userSelect: 'none' });
    const box = document.createElement('div');
    Object.assign(box.style, { position: 'fixed', display: 'none', border: '2px solid #fff', boxShadow: '0 0 0 9999px rgba(15,23,42,.35)', borderRadius: '4px', pointerEvents: 'none' });
    const note = document.createElement('div');
    note.textContent = hint;
    Object.assign(note.style, {
      position: 'fixed', top: '16px', left: '50%', transform: 'translateX(-50%)', padding: '8px 14px', borderRadius: '8px', background: '#111827', color: '#fff',
      font: '500 13px/1.4 system-ui, sans-serif', boxShadow: '0 6px 20px rgba(0,0,0,.25)', pointerEvents: 'none', maxWidth: '90vw', textAlign: 'center',
    });
    root.append(layer, box, note);
    document.documentElement.append(host);

    let start: { x: number; y: number } | null = null;
    const finish = async (result: Box | null) => {
      window.removeEventListener('keydown', onKey, true);
      host.remove();
      await nextFrame();
      await nextFrame();
      resolve(result);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      void finish(null);
    };
    window.addEventListener('keydown', onKey, true);
    layer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      start = { x: e.clientX, y: e.clientY };
      layer.setPointerCapture?.(e.pointerId);
      layer.style.background = 'transparent'; // the box's own shadow dims the rest
    });
    layer.addEventListener('pointermove', (e) => {
      if (!start) return;
      const b = boxBetween(start, { x: e.clientX, y: e.clientY });
      Object.assign(box.style, { display: 'block', left: `${b.x}px`, top: `${b.y}px`, width: `${b.width}px`, height: `${b.height}px` });
    });
    layer.addEventListener('pointerup', (e) => {
      if (!start) return;
      const b = boxBetween(start, { x: e.clientX, y: e.clientY });
      void finish(b.width >= MIN && b.height >= MIN ? b : null);
    });
  });
}

/** A short line at the top of the page, for a few seconds. */
export function pageNote(text: string, tone: 'ok' | 'error') {
  const host = document.createElement('my-password-note');
  Object.assign(host.style, { all: 'initial', position: 'fixed', top: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: Z });
  const root = host.attachShadow({ mode: 'closed' });
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.textContent = text;
  Object.assign(el.style, {
    padding: '10px 16px', borderRadius: '8px', background: tone === 'ok' ? '#14532d' : '#7f1d1d', color: '#fff',
    font: '500 13px/1.4 system-ui, sans-serif', boxShadow: '0 6px 20px rgba(0,0,0,.25)', maxWidth: '90vw',
  });
  root.append(el);
  document.documentElement.append(host);
  setTimeout(() => host.remove(), 6000);
}
