import { describe, expect, it } from 'vitest';
import { type MenuAction, type MenuState, type Option, initialMenuState, menuOptions, menuStep } from './menuState';

const items: Option[] = [
  { id: 'a', kind: 'item' },
  { id: 'b', kind: 'item', insecure: true },
  { id: 'c', kind: 'item' },
];
const run = (actions: MenuAction[], options = items, armed = true, start: MenuState = initialMenuState) => {
  let state = start;
  const ran: string[] = [];
  for (const a of actions) {
    const r = menuStep(state, a, options, armed);
    state = r.state;
    if (r.run) ran.push(r.run.id);
  }
  return { state, ran };
};
const key = (k: 'down' | 'up' | 'enter'): MenuAction => ({ type: 'key', key: k });

describe('menuStep', () => {
  it('starts on the first option, so Enter alone picks it', () => {
    expect(initialMenuState.index).toBe(0);
    expect(run([key('enter')]).ran).toEqual(['a']);
  });

  it('moves with the arrows and wraps around', () => {
    expect(run([key('down')]).state.index).toBe(1);
    expect(run([key('down'), key('down'), key('down')]).state.index).toBe(0);
    expect(run([key('up')]).state.index).toBe(2);
    expect(run([key('down'), key('down'), key('enter')]).ran).toEqual(['c']);
  });

  it('runs nothing before the visibility guard has armed, by key or by click', () => {
    expect(run([key('enter')], items, false).ran).toEqual([]);
    expect(run([{ type: 'activate', index: 2 }], items, false).ran).toEqual([]);
    // The highlight still moves, so the menu does not feel dead.
    expect(run([key('down')], items, false).state.index).toBe(1);
  });

  it('an https login on an http page needs a second activation', () => {
    const first = run([key('down'), key('enter')]);
    expect(first.ran).toEqual([]);
    expect(first.state.confirmId).toBe('b');
    expect(run([key('down'), key('enter'), key('enter')]).ran).toEqual(['b']);
    expect(run([{ type: 'activate', index: 1 }, { type: 'activate', index: 1 }]).ran).toEqual(['b']);
    // One by click and one by key still means twice on the same item.
    expect(run([{ type: 'activate', index: 1 }, key('enter')]).ran).toEqual(['b']);
  });

  it('moving away cancels the pending confirmation', () => {
    const r = run([key('down'), key('enter'), key('down'), key('up'), key('enter')]);
    expect(r.ran).toEqual([]);
    expect(r.state.confirmId).toBe('b');
    expect(run([key('down'), key('enter'), { type: 'hover', index: 0 }]).state.confirmId).toBeNull();
  });

  it('the first activation while unarmed does not count towards the confirmation', () => {
    let state = menuStep({ index: 1, confirmId: null }, key('enter'), items, false).state;
    expect(state.confirmId).toBeNull();
    const r = menuStep(state, key('enter'), items, true);
    state = r.state;
    expect(r.run).toBeNull();
    expect(state.confirmId).toBe('b');
  });

  it('a click activates that option and moves the highlight there', () => {
    const r = run([{ type: 'activate', index: 2 }]);
    expect(r.ran).toEqual(['c']);
    expect(r.state.index).toBe(2);
  });

  it('survives an empty or shrinking list', () => {
    expect(run([key('down'), key('enter')], []).ran).toEqual([]);
    const shrunk = menuStep({ index: 2, confirmId: 'c' }, { type: 'options' }, items.slice(0, 1), true);
    expect(shrunk.state).toEqual({ index: 0, confirmId: null });
    expect(menuStep({ index: 1, confirmId: 'b' }, { type: 'options' }, items, true).state.confirmId).toBe('b');
    expect(menuStep({ index: 0, confirmId: null }, { type: 'activate', index: 7 }, items, true).run).toBeNull();
  });
});

describe('menuOptions', () => {
  const list = { host: 'x.test', items: [{ id: 'a', name: 'A', username: '', insecure: true, seed: '' }] };

  it('a locked menu has one thing to do: type the master password', () => {
    expect(menuOptions({ ...list, status: 'locked', mode: 'fill', items: [] }, false)).toEqual([{ id: 'password', kind: 'password' }]);
  });

  it('a signed-out menu can only open the extension', () => {
    expect(menuOptions({ ...list, status: 'signedOut', mode: 'fill', items: [] }, false)).toEqual([{ id: 'unlock', kind: 'unlock' }]);
  });

  it('a login form lists its logins first, a sign-up form the new password first', () => {
    expect(menuOptions({ ...list, status: 'unlocked', mode: 'fill', canGenerate: true }, false).map((o) => o.id)).toEqual(['a', 'generate']);
    expect(menuOptions({ ...list, status: 'unlocked', mode: 'signup' }, true).map((o) => o.id)).toEqual(['use', 'a']);
    expect(menuOptions({ ...list, status: 'unlocked', mode: 'fill' }, false)).toEqual([{ id: 'a', kind: 'item', insecure: true }]);
  });

  it('has nothing to offer before it has loaded', () => {
    expect(menuOptions(null, false)).toEqual([]);
  });
});
