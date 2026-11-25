import { useEffect, useState } from 'react';

export const VISIBLE_FOR_MS = 400;

/** Clickjacking guard for UI embedded in pages: true only after the frame has been
 * fully visible (not transparent, transformed or covered) for VISIBLE_FOR_MS.
 * Uses IntersectionObserver v2 (trackVisibility); without it, a plain delay. */
export function useVisibleGuard(): boolean {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const arm = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setArmed(true), VISIBLE_FOR_MS);
    };
    const disarm = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      setArmed(false);
    };
    const supported = 'isVisible' in IntersectionObserverEntry.prototype;
    if (!supported) {
      arm();
      return () => {
        if (timer) clearTimeout(timer);
      };
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) ((e as IntersectionObserverEntry & { isVisible?: boolean }).isVisible ? arm : disarm)();
      },
      { threshold: [1], trackVisibility: true, delay: 100 } as IntersectionObserverInit,
    );
    io.observe(document.documentElement);
    return () => {
      io.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, []);
  return armed;
}
