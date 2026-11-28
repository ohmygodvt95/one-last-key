import { useEffect, useState } from 'react';
import { MENU_MIN_HEIGHT } from '../content/place';

export const VISIBLE_FOR_MS = 400;

/**
 * The size half of the guard. The frame's document is exactly as large as the frame (see
 * `html.mp-frame` in styles.css), so what the visibility observer vouches for is the frame itself;
 * a page could still crop the frame to a sliver. The frame must therefore show its whole content,
 * or at least as much as the content script itself leaves of a menu in a short window
 * (MENU_MIN_HEIGHT: the header and the first row).
 *
 * Content that is briefly taller than a frame of at least that height (a warning appeared and the
 * page has not resized the frame yet) is not a reason to disarm: what can be pressed is in plain
 * view, the rest is only scrolled out.
 */
export function showsEnough(o: { viewportHeight: number; contentHeight: number }): boolean {
  return o.viewportHeight >= Math.min(o.contentHeight, MENU_MIN_HEIGHT);
}

/**
 * The time half of the guard: `onChange(true)` only after `set(true)` has held for `ms` without a
 * `set(false)` in between; `set(false)` takes effect at once. A repeated `set(true)` while waiting
 * starts the wait again; once armed it changes nothing.
 */
export function armingTimer(onChange: (armed: boolean) => void, ms = VISIBLE_FOR_MS) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let armed = false;
  const clear = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  return {
    set(ok: boolean) {
      if (ok && armed) return;
      clear();
      if (ok) {
        timer = setTimeout(() => {
          timer = null;
          armed = true;
          onChange(true);
        }, ms);
      } else if (armed) {
        armed = false;
        onChange(false);
      }
    },
    stop: clear,
  };
}

/**
 * Clickjacking guard for UI embedded in pages: true only after the frame has been fully visible
 * (not transparent, transformed, covered, cropped or partly off-screen) for VISIBLE_FOR_MS.
 * Uses IntersectionObserver v2 (trackVisibility); without it, a plain delay.
 *
 * What is observed is the document element, which is always exactly the frame's viewport. It must
 * not be something that follows the content's size: content that outgrows the frame for a moment
 * (until the page's thread gets to resize the frame) would count as "not fully visible" and disarm.
 */
export function useVisibleGuard(): boolean {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const guard = armingTimer(setArmed);
    const supported = 'isVisible' in IntersectionObserverEntry.prototype;
    let visible = !supported;
    let enough = false;
    const update = () => guard.set(visible && enough);

    const io = supported
      ? new IntersectionObserver(
          (entries) => {
            for (const e of entries) visible = !!(e as IntersectionObserverEntry & { isVisible?: boolean }).isVisible;
            update();
          },
          { threshold: [1], trackVisibility: true, delay: 100 } as IntersectionObserverInit,
        )
      : null;
    io?.observe(document.documentElement);

    // Looked at again whenever a size changes, but acted on only when the answer does:
    // content that loads while the guard is waiting does not start the wait again.
    const onSize = () => {
      const next = showsEnough({ viewportHeight: window.innerHeight, contentHeight: document.body.scrollHeight });
      if (next === enough) return;
      enough = next;
      update();
    };
    const ro = new ResizeObserver(onSize);
    const root = document.getElementById('root');
    if (root) ro.observe(root);
    window.addEventListener('resize', onSize);
    onSize();

    return () => {
      io?.disconnect();
      ro.disconnect();
      window.removeEventListener('resize', onSize);
      guard.stop();
    };
  }, []);
  return armed;
}
