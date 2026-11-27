import { describe, expect, it } from 'vitest';
import { type Box, MENU_MAX_HEIGHT, iconInset, menuPlacement } from './place';

const viewport = { width: 1000, height: 700 };
const field = (top: number, left = 100): Box => ({ top, bottom: top + 36, left, right: left + 300 });

describe('menuPlacement', () => {
  it('goes below the field when it fits', () => {
    expect(menuPlacement({ anchor: field(100), height: 200, viewport })).toMatchObject({ side: 'below', top: 140, left: 100 });
  });

  it('flips above when there is no room below but there is above', () => {
    const p = menuPlacement({ anchor: field(600), height: 200, viewport });
    expect(p.side).toBe('above');
    expect(p.top).toBe(600 - 4 - 200); // its bottom edge sits just over the field
  });

  it('follows its own height: a short menu stays below, a taller one flips', () => {
    expect(menuPlacement({ anchor: field(560), height: 90, viewport }).side).toBe('below');
    expect(menuPlacement({ anchor: field(560), height: 240, viewport }).side).toBe('above');
  });

  it('with no room either way takes the roomier side and shortens the menu', () => {
    const short = { width: 1000, height: 300 };
    const low = menuPlacement({ anchor: field(180), height: 360, viewport: short });
    expect(low).toMatchObject({ side: 'above', maxHeight: 168, top: 180 - 4 - 168 });
    const high = menuPlacement({ anchor: field(40), height: 360, viewport: short });
    expect(high).toMatchObject({ side: 'below', maxHeight: 212, top: 80 });
  });

  it('never grows past its maximum height', () => {
    const p = menuPlacement({ anchor: field(700), height: 900, viewport: { width: 1000, height: 1400 } });
    expect(p.maxHeight).toBe(MENU_MAX_HEIGHT);
    expect(p.side).toBe('below');
  });

  it('stays inside the left and right edges', () => {
    expect(menuPlacement({ anchor: field(100, 900), height: 100, viewport }).left).toBe(1000 - 320 - 8);
    expect(menuPlacement({ anchor: field(100, -40), height: 100, viewport }).left).toBe(8);
  });
});

describe('iconInset', () => {
  const input: Box = { top: 100, bottom: 140, left: 100, right: 400 };
  const eye: Box = { top: 108, bottom: 132, left: 368, right: 392 };

  it('sits at the right end of a plain field', () => {
    expect(iconInset(input, [])).toBe(4);
  });

  it('moves left of a show-password toggle inside the field', () => {
    expect(iconInset(input, [eye])).toBe(400 - 368 + 4);
  });

  it('clears the leftmost of several controls', () => {
    const clear: Box = { top: 108, bottom: 132, left: 340, right: 364 };
    expect(iconInset(input, [eye, clear])).toBe(400 - 340 + 4);
  });

  it('ignores things that are not a small control in the right end of this field', () => {
    const otherRow: Box = { ...eye, top: 200, bottom: 224 };
    const farLeft: Box = { top: 108, bottom: 132, left: 110, right: 134 };
    const outside: Box = { top: 108, bottom: 132, left: 410, right: 434 };
    const wrapper: Box = { top: 96, bottom: 144, left: 96, right: 404 };
    const dot: Box = { top: 118, bottom: 122, left: 380, right: 384 };
    expect(iconInset(input, [otherRow, farLeft, outside, wrapper, dot])).toBe(4);
  });

  it('keeps its place in a field too narrow to move', () => {
    const narrow: Box = { top: 100, bottom: 140, left: 100, right: 220 };
    expect(iconInset(narrow, [{ top: 108, bottom: 132, left: 188, right: 212 }])).toBe(4);
  });
});
