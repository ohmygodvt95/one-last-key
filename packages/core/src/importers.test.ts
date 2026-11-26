import { describe, expect, it } from 'vitest';
import { ImportFormatError, detectAndParse } from './importers';

const lastpass = [
  'url,username,password,totp,extra,name,grouping,fav',
  'https://github.com/login,octo,gh-pass,GEZDGNBVGY3TQOJQ,,GitHub,,1',
  'https://ib.vietcombank.com.vn,0912345678,"p,a""ss",,"Ghi chú\ndòng 2",Vietcombank,Ngân hàng,0',
  'http://sn,,,,"secret note body",My note,Notes,0',
  'https://shop.example,me,shop-pw,,,Shop,Shopping\\Online,0',
  ',,,,,Empty,,0',
].join('\n');

describe('detectAndParse', () => {
  it('lastpass csv with grouping, fav, notes and secure note', () => {
    const r = detectAndParse(lastpass);
    expect(r.source).toBe('lastpass');
    expect(r.logins).toHaveLength(3);
    expect(r.logins[0]).toEqual({ name: 'GitHub', url: 'https://github.com/login', username: 'octo', password: 'gh-pass', notes: '', favorite: true, categoryName: null, totp: 'GEZDGNBVGY3TQOJQ' });
    expect(r.logins[1]).toMatchObject({ name: 'Vietcombank', password: 'p,a"ss', notes: 'Ghi chú\ndòng 2', categoryName: 'Ngân hàng', favorite: false });
    expect(r.logins[2]!.categoryName).toBe('Shopping / Online');
    expect(r.categories).toEqual(['Ngân hàng', 'Notes', 'Shopping / Online']);
    expect(r.notes).toEqual([{ name: 'My note', notes: 'secret note body', favorite: false, categoryName: 'Notes' }]);
    expect(r.skipped).toEqual([{ row: 6, reason: 'empty' }]);
  });

  it('chrome csv', () => {
    const r = detectAndParse('name,url,username,password,note\nGmail,https://accounts.google.com,me@gmail.com,pw,hello\n');
    expect(r.source).toBe('chrome');
    expect(r.logins).toEqual([{ name: 'Gmail', url: 'https://accounts.google.com', username: 'me@gmail.com', password: 'pw', notes: 'hello', favorite: false, categoryName: null }]);
    expect(r.notes).toEqual([]);
    expect(r.categories).toEqual([]);
  });

  it('header order and case do not matter', () => {
    const r = detectAndParse('Password,URL,Name,Username\npw,https://a.com,A,u\n');
    expect(r.source).toBe('chrome');
    expect(r.logins[0]).toMatchObject({ name: 'A', url: 'https://a.com', username: 'u', password: 'pw' });
  });

  it('name falls back to the host when empty', () => {
    const r = detectAndParse('name,url,username,password\n,https://login.example.com/x,u,p\n');
    expect(r.logins[0]!.name).toBe('login.example.com');
  });

  it('rejects csv without required columns', () => {
    expect(() => detectAndParse('name,url\nA,https://a.com\n')).toThrow(expect.objectContaining({ code: 'missing_columns' }));
  });

  it('unknown text is unknown_format', () => {
    expect(() => detectAndParse('hello world')).toThrow(ImportFormatError);
    expect(() => detectAndParse('')).toThrow(expect.objectContaining({ code: 'unknown_format' }));
  });

  it('vietnamese text survives', () => {
    const r = detectAndParse('name,url,username,password\nNgân hàng Á Châu,https://acb.com.vn,người dùng,mật khẩu đẹp\n');
    expect(r.logins[0]).toMatchObject({ name: 'Ngân hàng Á Châu', username: 'người dùng', password: 'mật khẩu đẹp' });
  });
});
