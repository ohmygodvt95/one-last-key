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

// Whether the person's last input was a key that moves focus (Tab, an arrow key). Any other key
// and any press of a pointer says no. Deliberately not a timer: under load the browser handles
// the next key before a timer set by the previous one.
let movedByKey = false;
let listening = false;
function watchInput() {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener(
    'keydown',
    (e) => {
      movedByKey = e.key === 'Tab' || e.key.startsWith('Arrow');
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    () => {
      movedByKey = false;
    },
    true,
  );
}

/**
 * Only focus that the person moved here with the keyboard shows the tooltip. Focus set by a click
 * or by code does not: a dialog that focuses its Close button when it opens would otherwise greet
 * everyone with "Close".
 */
function onlyKeyboardFocus(e: FocusEvent<HTMLElement>) {
  if (!movedByKey) e.preventDefault();
}

/**
 * Radix hands Esc to its topmost layer only, and an open tooltip is one: with a tooltip showing,
 * the first Esc would close just the tooltip and leave the dialog or menu under it open. So once
 * the tooltip is really gone (it is still the top layer until React has removed it), the key
 * press is passed on to whatever is below.
 */
let passing = false;
function passEscapeOn() {
  if (passing) return;
  passing = true;
  let tries = 0;
  const attempt = () => {
    if (document.querySelector('[data-olk-tooltip]') && ++tries < 30) return void setTimeout(attempt, 10);
    passing = false;
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  };
  setTimeout(attempt, 0);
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
  watchInput();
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
          data-olk-tooltip=""
          onEscapeKeyDown={(e) => {
            // Nothing else sees this press; everything sees the one that is passed on.
            e.stopImmediatePropagation();
            passEscapeOn();
          }}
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
