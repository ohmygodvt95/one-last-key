// Where the in-page menu and the field icon go. Pure geometry in viewport coordinates.

export type Box = { top: number; bottom: number; left: number; right: number };

export const MENU_WIDTH = 320;
export const MENU_MAX_HEIGHT = 380;
/** The least that is left of a menu in a short window. The frame's own guard accepts nothing smaller (useVisibleGuard.ts). */
export const MENU_MIN_HEIGHT = 96;
const GAP = 4;
const MARGIN = 8;

export type Placement = { left: number; top: number; side: 'below' | 'above'; maxHeight: number };

/**
 * Below the field when the menu fits there; otherwise above it when it fits there; otherwise on
 * the roomier side, shortened to what is left (the menu scrolls inside).
 */
export function menuPlacement(o: { anchor: Box; height: number; viewport: { width: number; height: number }; width?: number }): Placement {
  const width = o.width ?? MENU_WIDTH;
  const wanted = Math.min(o.height, MENU_MAX_HEIGHT);
  const below = o.viewport.height - o.anchor.bottom - GAP - MARGIN;
  const above = o.anchor.top - GAP - MARGIN;
  const side: Placement['side'] = wanted <= below || below >= above ? 'below' : 'above';
  const room = side === 'below' ? below : above;
  const maxHeight = Math.max(MENU_MIN_HEIGHT, Math.min(MENU_MAX_HEIGHT, Math.floor(room)));
  const shown = Math.min(wanted, maxHeight);
  const left = Math.max(MARGIN, Math.min(o.anchor.left, o.viewport.width - width - MARGIN));
  return { left, top: side === 'below' ? o.anchor.bottom + GAP : o.anchor.top - GAP - shown, side, maxHeight };
}

export const ICON_SIZE = 22;
const ICON_GAP = 4;
/** How far from the field's right edge a control of the site can start and still count as "inside" it. */
const TOGGLE_ZONE = 64;
const TOGGLE_MAX = 48;
const TOGGLE_MIN = 8;
/** Room that must stay for typing left of our icon. */
const MIN_TEXT_ROOM = 72;

/**
 * Distance between the field's right edge and our icon's right edge. Normally a small gap; when
 * the site keeps a control of its own there (a show-password eye, a clear button), our icon sits
 * to the left of it instead of on top.
 */
export function iconInset(input: Box, controls: readonly Box[]): number {
  let inset = ICON_GAP;
  for (const c of controls) {
    const w = c.right - c.left;
    const h = c.bottom - c.top;
    if (w < TOGGLE_MIN || h < TOGGLE_MIN || w > TOGGLE_MAX || h > TOGGLE_MAX) continue;
    if (c.bottom <= input.top || c.top >= input.bottom) continue; // not on the field's row
    if (c.right > input.right + 2 || c.left < input.right - TOGGLE_ZONE) continue; // not in its right end
    inset = Math.max(inset, input.right - c.left + ICON_GAP);
  }
  return input.right - input.left - inset - ICON_SIZE < MIN_TEXT_ROOM ? ICON_GAP : inset;
}
