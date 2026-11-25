import { beforeEach, describe, expect, it } from 'vitest';
import { detectLoginForms } from './detect';

const html = (s: string) => {
  document.body.innerHTML = s;
};
const ids = (r: ReturnType<typeof detectLoginForms>) => r.map((f) => ({ kind: f.kind, username: f.username?.id ?? null, password: f.password?.id ?? null, newPasswords: f.newPasswords.map((p) => p.id) }));

beforeEach(() => html(''));

describe('detectLoginForms', () => {
  it('detects classic login', () => {
    html(`<form><input id="u" name="username"><input id="p" type="password"><button>Login</button></form>`);
    expect(ids(detectLoginForms(document, { layout: false }))).toEqual([{ kind: 'login', username: 'u', password: 'p', newPasswords: [] }]);
  });

  it('detects email+password by autocomplete and prefers it over other text fields', () => {
    html(`<form><input id="name" name="fullname"><input id="e" type="email" autocomplete="email"><input id="p" type="password" autocomplete="current-password"></form>`);
    expect(ids(detectLoginForms(document, { layout: false }))[0]).toMatchObject({ kind: 'login', username: 'e', password: 'p' });
  });

  it('uses the nearest preceding text field when nothing is labelled', () => {
    html(`<form><input id="a"><input id="b"><input id="p" type="password"></form>`);
    expect(ids(detectLoginForms(document, { layout: false }))[0]).toMatchObject({ username: 'b', password: 'p' });
  });

  it('signup with two password fields', () => {
    html(`<form><input id="e" type="email"><input id="p1" type="password"><input id="p2" type="password"></form>`);
    expect(ids(detectLoginForms(document, { layout: false }))).toEqual([{ kind: 'signup', username: 'e', password: 'p1', newPasswords: ['p1', 'p2'] }]);
  });

  it('new-password autocomplete marks signup', () => {
    html(`<form><input id="u" autocomplete="username"><input id="p" type="password" autocomplete="new-password"></form>`);
    expect(ids(detectLoginForms(document, { layout: false }))[0]).toMatchObject({ kind: 'signup', newPasswords: ['p'] });
  });

  it('change-password form: current + new', () => {
    html(`<form><input id="c" type="password" autocomplete="current-password"><input id="n1" type="password" autocomplete="new-password"><input id="n2" type="password" autocomplete="new-password"></form>`);
    expect(ids(detectLoginForms(document, { layout: false }))[0]).toMatchObject({ kind: 'signup', password: 'c', newPasswords: ['n1', 'n2'] });
  });

  it('username-only step', () => {
    html(`<form><input id="id" name="identifier" type="email" autocomplete="username"><button>Next</button></form>`);
    expect(ids(detectLoginForms(document, { layout: false }))).toEqual([{ kind: 'username-only', username: 'id', password: null, newPasswords: [] }]);
  });

  it('a lone text field that does not look like a username is ignored', () => {
    html(`<form><input id="c" name="comment"><button>Send</button></form>`);
    expect(detectLoginForms(document, { layout: false })).toEqual([]);
  });

  it('ignores hidden and search fields', () => {
    html(`<form role="search"><input id="q" name="q" type="search"></form>
      <form><input id="hid" type="hidden" name="user"><input id="nd" name="login" style="display:none"><input id="u" name="email"><input id="p" type="password"><input id="p-hidden" type="password" hidden></form>`);
    expect(ids(detectLoginForms(document, { layout: false }))).toEqual([{ kind: 'login', username: 'u', password: 'p', newPasswords: [] }]);
  });

  it('works without a form element', () => {
    html(`<div><input id="u" placeholder="Tên đăng nhập"><input id="p" type="password"></div>`);
    expect(ids(detectLoginForms(document, { layout: false }))[0]).toMatchObject({ username: 'u', password: 'p' });
  });

  it('finds fields in open shadow roots', () => {
    html(`<my-login></my-login>`);
    const root = document.querySelector('my-login')!.attachShadow({ mode: 'open' });
    root.innerHTML = `<form><input id="su" autocomplete="username"><input id="sp" type="password"></form>`;
    expect(ids(detectLoginForms(document, { layout: false }))).toEqual([{ kind: 'login', username: 'su', password: 'sp', newPasswords: [] }]);
  });

  it('two separate login forms are reported separately', () => {
    html(`<form><input id="u1" name="user"><input id="p1" type="password"></form><form><input id="u2" name="user"><input id="p2" type="password"></form>`);
    expect(ids(detectLoginForms(document, { layout: false })).map((f) => f.password)).toEqual(['p1', 'p2']);
  });
});
