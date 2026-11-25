import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Captured, CaptureWatcher } from './capture';
import { detectLoginForms } from './detect';

let got: Captured[];
let watcher: CaptureWatcher;
const html = (s: string) => (document.body.innerHTML = s);
const type = (id: string, v: string) => {
  (document.getElementById(id) as HTMLInputElement).value = v;
};

beforeEach(() => {
  got = [];
  // jsdom events are untrusted; the trusted-event rule has its own test below.
  watcher = new CaptureWatcher(() => detectLoginForms(document, { layout: false }), (c) => got.push(c), { requireTrusted: false });
});
afterEach(() => watcher.stop());

describe('CaptureWatcher', () => {
  it('captures username and password on submit', () => {
    html(`<form id="f" action="javascript:void 0"><input id="u" name="username"><input id="p" type="password"><button id="b">Go</button></form>`);
    watcher.rescan();
    type('u', 'alice');
    type('p', 's3cret');
    document.getElementById('f')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(got).toEqual([{ username: 'alice', password: 's3cret', kind: 'login' }]);
  });

  it('captures on Enter in the password field and on submit-button click without a form submit', () => {
    html(`<div><input id="u" autocomplete="username"><input id="p" type="password"><button id="b" type="button">Sign in</button></div>`);
    watcher.rescan();
    type('u', 'bob');
    type('p', 'pw1');
    document.getElementById('p')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(got.at(-1)).toEqual({ username: 'bob', password: 'pw1', kind: 'login' });
    type('p', 'pw2');
    document.getElementById('b')!.click();
    expect(got.at(-1)).toEqual({ username: 'bob', password: 'pw2', kind: 'login' });
  });

  it('captures when a filled password field disappears (SPA)', async () => {
    vi.useFakeTimers();
    html(`<div id="app"><input id="u" name="email" type="email"><input id="p" type="password"></div>`);
    watcher.rescan();
    type('u', 'spa@x.com');
    type('p', 'spa-pw');
    watcher.rescan(); // remembers values
    document.getElementById('app')!.innerHTML = '<h1>Welcome</h1>';
    watcher.rescan();
    expect(got).toEqual([{ username: 'spa@x.com', password: 'spa-pw', kind: 'login' }]);
    vi.useRealTimers();
  });

  it('signup captures the new password', () => {
    html(`<form id="f"><input id="e" type="email"><input id="p1" type="password"><input id="p2" type="password"></form>`);
    watcher.rescan();
    type('e', 'new@x.com');
    type('p1', 'Np-1');
    type('p2', 'Np-1');
    document.getElementById('f')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(got).toEqual([{ username: 'new@x.com', password: 'Np-1', kind: 'signup' }]);
  });

  it('clicking a non-submit button (show password, cookie banner) does not capture', () => {
    html(`<form id="f"><input id="u" name="user"><input id="p" type="password"><button type="button" id="show">Hiện</button><button id="go">Đăng nhập</button></form>
      <div><button id="cookie">Đồng ý cookie</button></div>`);
    watcher.rescan();
    type('u', 'x');
    type('p', 'pw');
    document.getElementById('show')!.click();
    document.getElementById('cookie')!.click();
    expect(got).toEqual([]);
    document.getElementById('go')!.click();
    expect(got).toHaveLength(1);
  });

  it('formless fields capture only on a button that looks like sign-in', () => {
    html(`<div><input id="u" autocomplete="username"><input id="p" type="password"><button id="x" type="button">Hiện mật khẩu</button><button id="s" type="button">Tiếp tục</button></div>`);
    watcher.rescan();
    type('u', 'y');
    type('p', 'pw');
    document.getElementById('x')!.click();
    expect(got).toEqual([]);
    document.getElementById('s')!.click();
    expect(got).toHaveLength(1);
  });

  it('script-generated (untrusted) events are ignored', () => {
    const strict = new CaptureWatcher(() => detectLoginForms(document, { layout: false }), (c) => got.push(c));
    html(`<form id="f"><input id="u" name="user"><input id="p" type="password"></form>`);
    strict.rescan();
    watcher.rescan();
    type('u', 'x');
    type('p', 'pw');
    document.getElementById('f')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    strict.stop();
    expect(got.filter((g) => g.username === 'x')).toHaveLength(1); // only the lenient watcher saw it
  });

  it('ignores an empty password and does not report the same values twice in a row', () => {
    html(`<form id="f"><input id="u" name="user"><input id="p" type="password"></form>`);
    watcher.rescan();
    type('u', 'x');
    document.getElementById('f')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(got).toEqual([]);
    type('p', 'pw');
    document.getElementById('f')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    document.getElementById('f')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(got).toHaveLength(1);
  });
});
