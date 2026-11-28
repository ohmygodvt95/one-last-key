import { Dialog as RDialog } from 'radix-ui';
import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cx } from './cx';
import { Button } from './index';

export type TourRect = { top: number; left: number; width: number; height: number };
export type TourSide = 'bottom' | 'top' | 'right' | 'left';
export type TourPlacement = { top: number; left: number; side: TourSide | 'center' | 'over' };

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, Math.max(min, max)));

/**
 * Where the tour's popover goes: beside the target on the first side with room for it (the
 * preferred side first, then below, above, right, left), kept inside the viewport.
 * Without a target it is centred; next to a target that leaves no room on any side (it fills
 * the screen, as a list does on a phone) it sits over the target's lower part.
 */
export function placeTour(
  target: TourRect | null,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  opts: { prefer?: TourSide; gap?: number; margin?: number } = {},
): TourPlacement {
  const { prefer, gap = 14, margin = 12 } = opts;
  const maxLeft = viewport.width - size.width - margin;
  const maxTop = viewport.height - size.height - margin;
  if (!target) return { side: 'center', top: clamp((viewport.height - size.height) / 2, margin, maxTop), left: clamp((viewport.width - size.width) / 2, margin, maxLeft) };

  const room: Record<TourSide, number> = {
    bottom: viewport.height - (target.top + target.height) - gap - margin - size.height,
    top: target.top - gap - margin - size.height,
    right: viewport.width - (target.left + target.width) - gap - margin - size.width,
    left: target.left - gap - margin - size.width,
  };
  const order: TourSide[] = ['bottom', 'top', 'right', 'left'];
  const side = (prefer ? [prefer, ...order] : order).find((s) => room[s] >= 0);
  const alongX = clamp(target.left + target.width / 2 - size.width / 2, margin, maxLeft);
  const alongY = clamp(target.top + target.height / 2 - size.height / 2, margin, maxTop);
  switch (side) {
    case 'bottom':
      return { side, top: target.top + target.height + gap, left: alongX };
    case 'top':
      return { side, top: target.top - gap - size.height, left: alongX };
    case 'right':
      return { side, top: alongY, left: target.left + target.width + gap };
    case 'left':
      return { side, top: alongY, left: target.left - gap - size.width };
    default:
      return { side: 'over', top: maxTop < margin ? margin : Math.max(margin, maxTop - margin), left: clamp((viewport.width - size.width) / 2, margin, maxLeft) };
  }
}

export type TourStep = {
  id: string;
  title: string;
  body: ReactNode;
  /** CSS selector(s) of the element to point at; the first one that is on screen wins. None: a centred step. */
  target?: string | readonly string[];
  /** Leave the step out when none of its targets is on screen (instead of showing it centred). */
  optional?: boolean;
  /** The side to try first. */
  side?: TourSide;
  /** Space between the target and the spotlight's edge, in px (default 6). */
  padding?: number;
};

export type TourLabels = {
  back: string;
  next: string;
  done: string;
  skip: string;
  /** Screen-reader text for the position, e.g. (2, 7) => "Bước 2 trên 7". */
  step: (n: number, total: number) => string;
};

function rectOf(el: Element): TourRect | null {
  if (!el.isConnected) return null;
  const check = (el as Element & { checkVisibility?: (o?: object) => boolean }).checkVisibility;
  if (typeof check === 'function' && !check.call(el, { visibilityProperty: true })) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

/** The first of a step's targets that is rendered and has a size. */
export function findTourTarget(step: Pick<TourStep, 'target'>, root: ParentNode = document): Element | null {
  const selectors = step.target === undefined ? [] : typeof step.target === 'string' ? [step.target] : step.target;
  for (const sel of selectors) {
    for (const el of root.querySelectorAll(sel)) if (rectOf(el)) return el;
  }
  return null;
}

/**
 * A step-by-step tour over the live page: a spotlight on each step's target and a popover with
 * the title, a sentence or two, the position ("2/7") and Back / Next / Skip (Done on the last step).
 *
 * It is a modal dialog: focus moves into the popover and returns afterwards, the page behind
 * takes no clicks, Esc ends it, ← → move between steps, Enter presses the focused button.
 * `onClose` says how it ended; both ways count as "seen" for the caller.
 * Steps are settled when the tour opens: `optional` steps with no target on screen are left out.
 */
export function Tour({ open, steps, labels, onClose }: { open: boolean; steps: readonly TourStep[]; labels: TourLabels; onClose: (how: 'done' | 'skip') => void }) {
  return open ? <TourRun steps={steps} labels={labels} onClose={onClose} /> : null;
}

function TourRun({ steps, labels, onClose }: { steps: readonly TourStep[]; labels: TourLabels; onClose: (how: 'done' | 'skip') => void }) {
  // Settled once, so the count ("2/7") does not change under the person.
  const [active] = useState(() => steps.filter((s) => !s.optional || findTourTarget(s) !== null));
  const [index, setIndex] = useState(0);
  const step = active[Math.min(index, active.length - 1)];
  const last = index >= active.length - 1;

  const opener = useRef<HTMLElement | null>(typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null);
  // State, not a ref: the popover mounts a moment after the tour (Radix portals it), and placing has to wait for its size.
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const [rect, setRect] = useState<TourRect | null>(null);
  const [place, setPlace] = useState<TourPlacement | null>(null);

  const measure = useCallback(() => {
    if (!step) return;
    const el = findTourTarget(step);
    const pad = step.padding ?? 6;
    const r = el ? rectOf(el) : null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Never light up more than the viewport.
    const lit = r
      ? (() => {
          const top = Math.max(4, r.top - pad);
          const left = Math.max(4, r.left - pad);
          return { top, left, width: Math.min(vw - 4, r.left + r.width + pad) - left, height: Math.min(vh - 4, r.top + r.height + pad) - top };
        })()
      : null;
    const visible = lit && lit.width > 0 && lit.height > 0 ? lit : null;
    setRect((prev) => (same(prev, visible) ? prev : visible));
    if (!panel) return;
    const box = panel.getBoundingClientRect();
    const next = placeTour(visible, { width: box.width, height: box.height }, { width: vw, height: vh }, { prefer: step.side });
    setPlace((prev) => (prev && prev.top === next.top && prev.left === next.left && prev.side === next.side ? prev : next));
  }, [step, panel]);

  // Bring the target into view, then follow it: the page may scroll, resize or re-lay out under the tour.
  useLayoutEffect(() => {
    if (!step) return;
    findTourTarget(step)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    measure();
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener('resize', later);
    window.addEventListener('scroll', later, true);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later);
    ro?.observe(document.documentElement);
    if (panel) ro?.observe(panel);
    const settle = setTimeout(measure, 250); // after fonts and entrance animations
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      window.removeEventListener('resize', later);
      window.removeEventListener('scroll', later, true);
      ro?.disconnect();
    };
  }, [step, measure, panel]);

  // Each step starts with focus on its main button, so Enter moves on.
  useEffect(() => {
    primary.current?.focus({ preventScroll: true });
  }, [index]);

  const go = (to: number) => setIndex(clamp(to, 0, active.length - 1));
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight' && !last) go(index + 1);
    else if (e.key === 'ArrowLeft' && index > 0) go(index - 1);
    else return;
    e.preventDefault();
  };

  const position = useMemo(() => labels.step(index + 1, active.length), [labels, index, active.length]);
  if (!step) return null;

  return (
    <RDialog.Root open onOpenChange={(o) => !o && onClose('skip')}>
      <RDialog.Portal>
        {rect ? (
          <div
            aria-hidden="true"
            data-tour-spotlight=""
            className="pointer-events-none fixed z-[60] rounded-card shadow-[0_0_0_200vmax_var(--olk-overlay)] outline-2 outline-accent transition-[top,left,width,height] duration-200 ease-out-quick"
            style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
          />
        ) : (
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] bg-overlay" />
        )}
        <RDialog.Content
          ref={setPanel}
          data-tour-step={step.id}
          data-side={place?.side}
          onKeyDown={onKeyDown}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            primary.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
          }}
          // A click on the dimmed page is not an answer: only the buttons and Esc end the tour.
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className={cx(
            'fixed z-[61] w-80 max-w-[calc(100vw-1.5rem)] rounded-card border bg-surface-raised p-4 text-fg shadow-overlay transition-[top,left] duration-200 ease-out-quick focus:outline-none',
            // Not `invisible`: until it is placed it must still be able to take focus.
            !place && 'opacity-0',
          )}
          style={{ top: place?.top ?? 0, left: place?.left ?? 0 }}
        >
          <p className="sr-only" aria-live="polite">
            {position}
          </p>
          <RDialog.Title className="pr-10 text-md leading-snug font-semibold">{step.title}</RDialog.Title>
          <span aria-hidden="true" className="absolute top-4 right-4 text-xs font-medium text-fg-subtle tabular-nums">
            {index + 1}/{active.length}
          </span>
          <RDialog.Description asChild>
            <div className="mt-1.5 text-sm leading-relaxed text-fg-muted">{step.body}</div>
          </RDialog.Description>
          <div className="mt-4 flex items-center gap-2">
            {!last && (
              <Button variant="ghost" size="sm" className="-ml-2" onClick={() => onClose('skip')}>
                {labels.skip}
              </Button>
            )}
            <div className="ml-auto flex gap-2">
              {index > 0 && (
                <Button variant="secondary" size="sm" onClick={() => go(index - 1)}>
                  {labels.back}
                </Button>
              )}
              <Button ref={primary} size="sm" onClick={() => (last ? onClose('done') : go(index + 1))}>
                {last ? labels.done : labels.next}
              </Button>
            </div>
          </div>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

const same = (a: TourRect | null, b: TourRect | null) => a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);
