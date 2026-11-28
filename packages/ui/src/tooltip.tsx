import { Tooltip as RTooltip } from 'radix-ui';
import { type FocusEvent, type HTMLAttributes, type ReactElement, type ReactNode, cloneElement, createContext, forwardRef, useContext } from 'react';
import { Kbd } from './display';

/** null: no provider above. `native`: tooltips fall back to the browser's own `title`. */
const Mode = createContext<'rich' | 'native' | null>(null);

/**
 * One per app, around everything: tooltips below it share the open delay, and moving from one
 * control to its neighbour shows the next tooltip at once instead of waiting again.
 *
 * `native` is for a surface that cannot hold a tooltip (the extension's in-page frame is exactly
 * as large as its content, so anything drawn beside a control would be cut off): there every
 * Tooltip and IconButton sets the browser's `title` instead, which is drawn outside the frame.
 */
export function TooltipProvider({ delay = 350, native = false, children }: { delay?: number; native?: boolean; children: ReactNode }) {
  if (native) return <Mode.Provider value="native">{children}</Mode.Provider>;
  return (
    <RTooltip.Provider delayDuration={delay} skipDelayDuration={500} disableHoverableContent>
      <Mode.Provider value="rich">{children}</Mode.Provider>
    </RTooltip.Provider>
  );
}

// True while a Tab or arrow key press is being handled: focus that moves now was moved by the person.
let movingByKey = false;
let listening = false;
function watchKeys() {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Tab' && !e.key.startsWith('Arrow')) return;
      movingByKey = true;
      setTimeout(() => {
        movingByKey = false;
      }, 0);
    },
    true,
  );
}

/**
 * Only focus that the person moved here with the keyboard shows the tooltip. Focus set by a click
 * or by code does not: a dialog that focuses its Close button would otherwise open a tooltip that
 * swallows the first Esc.
 */
function onlyKeyboardFocus(e: FocusEvent<HTMLElement>) {
  if (!movingByKey) e.preventDefault();
}

export type TooltipProps = {
  label: ReactNode;
  /** One key or a chord; each entry renders as a <Kbd>. */
  shortcut?: string | readonly string[];
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  /** Open delay in ms for this tooltip only (default: the provider's). */
  delay?: number;
  /** A single element that accepts a ref (Button, IconButton, a DOM element). */
  children: ReactElement;
};

/**
 * Hover/focus hint for a control, with an optional shortcut: <Tooltip label="Tìm" shortcut={['Ctrl', 'K']}>.
 * It is a hint, never the control's only name: icon-only controls keep their `aria-label`.
 * Opens on hover (mouse or pen, not touch) and on keyboard focus; closes on Esc, on a press and when
 * the pointer leaves. It never takes clicks, so it cannot cover a neighbouring control, and it stays
 * inside the viewport (8px from every edge), flipping sides when there is no room.
 *
 * Props it does not know (and the ref) go on to the child, so it can itself be the trigger of a
 * Menu or sit inside any other `asChild` slot: <Menu trigger={<Tooltip label="…"><Button /></Tooltip>}>.
 */
export const Tooltip = forwardRef<HTMLElement, TooltipProps & Omit<HTMLAttributes<HTMLElement>, 'children'>>(function Tooltip(
  { label, shortcut, side = 'bottom', align = 'center', delay, children, onFocus, ...rest },
  ref,
) {
  const mode = useContext(Mode);
  watchKeys();
  if (mode === 'native') {
    return cloneElement(children as ReactElement<Record<string, unknown>>, { ...rest, ...(onFocus ? { onFocus } : {}), ...(ref ? { ref } : {}), ...(typeof label === 'string' ? { title: label } : {}) });
  }
  const keys = shortcut === undefined ? [] : typeof shortcut === 'string' ? [shortcut] : shortcut;
  const tip = (
    <RTooltip.Root delayDuration={delay}>
      <RTooltip.Trigger
        asChild
        ref={ref as never}
        {...rest}
        onFocus={(e) => {
          onFocus?.(e);
          onlyKeyboardFocus(e);
        }}
      >
        {children}
      </RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content
          side={side}
          align={align}
          sideOffset={6}
          collisionPadding={8}
          arrowPadding={8}
          className="pointer-events-none z-[80] flex max-w-64 animate-overlay-in items-center gap-2 rounded-control bg-surface-inverse px-2.5 py-1.5 text-ui font-medium text-fg-inverse shadow-overlay select-none"
        >
          <span className="min-w-0 break-words">{label}</span>
          {keys.length > 0 && (
            <span className="flex shrink-0 items-center gap-0.5">
              {keys.map((k) => (
                <Kbd key={k} tone="inverse">
                  {k}
                </Kbd>
              ))}
            </span>
          )}
          <RTooltip.Arrow width={10} height={5} className="fill-surface-inverse" />
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
  return mode === 'rich' ? tip : <TooltipProvider delay={delay}>{tip}</TooltipProvider>;
});
