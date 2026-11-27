import { describe, expect, it } from 'vitest';
import { ApiClient } from './api';
import { generateKey } from './crypto';
import type { ImportedLogin, ParsedImport } from './importers';
import { planImport, prepareImport, runImport } from './importPlan';
import { type CategoryData, type LoginData, type VaultItem, isLogin } from './items';
import { VaultStore } from './sync';
import { FakeServer } from './testing/fakeServer';

const imp = (name: string, over: Partial<ImportedLogin> = {}): ImportedLogin => ({
  name, url: `https://${name.toLowerCase()}.com`, username: 'me', password: `${name}-pw`, notes: '', favorite: false, categoryName: null, ...over,
});
const parsed = (logins: ImportedLogin[]): ParsedImport => ({
  source: 'lastpass', logins, categories: [...new Set(logins.map((l) => l.categoryName).filter((c): c is string => !!c))], skipped: [],
});
const existingLogin = (id: string, url: string, username: string, password: string, deletedAt: string | null = null): VaultItem => ({
  id, revision: 1, deletedAt,
  data: { kind: 'login', name: id, urls: [{ url, match: 'domain' }], username, password, notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null },
});

function newStore() {
  const srv = new FakeServer();
  const api = new ApiClient('http://api.test', async () => 'tok', srv.fetch);
  return new VaultStore(api, 'u1', generateKey());
}

describe('planImport', () => {
  it('plan skips duplicates against vault and within file', () => {
    const existing = [
      existingLogin('e1', 'https://GitHub.com/', 'me', 'GitHub-pw'),
      existingLogin('e2', 'https://old.com', 'me', 'Old-pw', '2026-01-01T00:00:00Z'), // trashed: does not count
    ];
    const plan = planImport(existing, parsed([imp('GitHub'), imp('Old'), imp('Mail'), imp('Mail'), imp('Mail', { password: 'other' })]));
    expect(plan.logins.map((l) => `${l.name}:${l.password}`)).toEqual(['Old:Old-pw', 'Mail:Mail-pw', 'Mail:other']);
    expect(plan.duplicates).toBe(2);
  });

  it('entries without a URL are told apart by name and notes', () => {
    const noUrl = (name: string, notes = '') => imp(name, { url: '', username: 'me@x.com', password: 'reused', notes });
    const plan = planImport([], parsed([noUrl('Steam'), noUrl('Epic'), noUrl('Note A', 'a'), noUrl('Note A', 'b'), noUrl('Steam')]));
    expect(plan.logins.map((l) => `${l.name}/${l.notes}`)).toEqual(['Steam/', 'Epic/', 'Note A/a', 'Note A/b']);
    expect(plan.duplicates).toBe(1);
    // …and still deduplicate against the vault on re-import
    const existing = [{ ...existingLogin('e', '', 'me@x.com', 'reused'), data: { ...(existingLogin('e', '', 'me@x.com', 'reused').data as LoginData), name: 'Epic', urls: [] } }];
    expect(planImport(existing, parsed([noUrl('Epic')])).duplicates).toBe(1);
  });

  it('URL paths keep their case when comparing duplicates', () => {
    const existing = [existingLogin('e1', 'HTTPS://Example.COM/A', 'me', 'pw')];
    expect(planImport(existing, parsed([imp('x', { url: 'https://example.com/A', password: 'pw' })])).duplicates).toBe(1);
    expect(planImport(existing, parsed([imp('y', { url: 'https://example.com/a', password: 'pw' })])).duplicates).toBe(0);
  });

  it('plan creates only missing categories case-insensitively', () => {
    const existing: VaultItem[] = [{ id: 'c1', revision: 1, deletedAt: null, data: { kind: 'category', name: 'Ngân Hàng' } }];
    const plan = planImport(existing, parsed([imp('A', { categoryName: 'ngân hàng' }), imp('B', { categoryName: 'Mua sắm' })]));
    expect(plan.newCategories).toEqual(['Mua sắm']);
  });

  it('plan drops categories whose logins are all duplicates', () => {
    const existing = [existingLogin('e1', 'https://a.com', 'me', 'A-pw')];
    const plan = planImport(existing, parsed([imp('A', { categoryName: 'Only dup' })]));
    expect(plan.newCategories).toEqual([]);
  });

  it('keeps empty categories from own exports', () => {
    const p: ParsedImport = { source: 'my-password', logins: [], categories: ['Trống'], skipped: [] };
    expect(planImport([], p).newCategories).toEqual(['Trống']);
  });
});

describe('runImport', () => {
  it('run imports logins into categories', async () => {
    const store = newStore();
    await store.save(null, { kind: 'category', name: 'Ngân hàng' } satisfies CategoryData);
    const plan = planImport(store.items(), parsed([
      imp('Bank', { categoryName: 'ngân hàng', favorite: true, notes: 'n1\nn2' }),
      imp('Shop', { categoryName: 'Mua sắm' }),
      imp('Multi', { urls: [{ url: 'https://a.com', match: 'domain' }, { url: 'https://b.com', match: 'host' }], url: 'https://a.com' }),
    ]));
    const res = await runImport(store, plan);
    expect(res).toEqual({ imported: 3, updated: 0, failed: [] });
    const cats = new Map(store.items().filter((i) => i.data.kind === 'category').map((i) => [(i.data as CategoryData).name, i.id]));
    expect([...cats.keys()].sort()).toEqual(['Mua sắm', 'Ngân hàng']);
    const logins = store.items().filter((i) => isLogin(i.data)).map((i) => i.data as LoginData);
    const bank = logins.find((l) => l.name === 'Bank')!;
    expect(bank).toMatchObject({ categoryId: cats.get('Ngân hàng'), favorite: true, notes: 'n1\nn2', urls: [{ url: 'https://bank.com', match: 'domain' }], passwordUpdatedAt: null });
    expect(logins.find((l) => l.name === 'Shop')!.categoryId).toBe(cats.get('Mua sắm'));
    expect(logins.find((l) => l.name === 'Multi')!.urls).toHaveLength(2);
  });

  it('reimport skips duplicates', async () => {
    const store = newStore();
    const file = parsed([imp('A', { categoryName: 'X' }), imp('B')]);
    await runImport(store, planImport(store.items(), file));
    const again = planImport(store.items(), file);
    expect(again).toMatchObject({ duplicates: 2, newCategories: [] });
    expect(again.logins).toHaveLength(0);
    expect(await runImport(store, again)).toEqual({ imported: 0, updated: 0, failed: [] });
    expect(store.items()).toHaveLength(3);
  });

  it('continues past failing items and reports them', async () => {
    const store = newStore();
    const huge = 'x'.repeat(70_000);
    const fake = new FakeServer();
    // The fake server enforces the backend's 64 KiB limit.
    const api = new ApiClient('http://api.test', async () => 'tok', async (input, init) => {
      if (init?.method === 'PUT' && String(init.body).length > 65_536 + 100) {
        return new Response(JSON.stringify({ error: 'item_too_large' }), { status: 413 });
      }
      return fake.fetch(input, init);
    });
    const s2 = new VaultStore(api, 'u1', generateKey());
    const res = await runImport(s2, planImport([], parsed([imp('Ok1'), imp('Big', { notes: huge }), imp('Ok2')])));
    expect(res.imported).toBe(2);
    expect(res.failed).toEqual([{ name: 'Big', error: 'item_too_large' }]);
    expect(s2.items().map((i) => (i.data as LoginData).name).sort()).toEqual(['Ok1', 'Ok2']);
    expect(store.items()).toHaveLength(0);
  });

  it('imports profiles and skips identical ones', async () => {
    const store = newStore();
    const profile = { name: 'Nhà', fullName: 'An', email: 'a@x', phone: '', company: '', address1: '', address2: '', city: '', state: '', postalCode: '', country: '', categoryName: null };
    const file: ParsedImport = { source: 'my-password', logins: [], categories: [], skipped: [], profiles: [profile, { ...profile }] };
    const plan = planImport(store.items(), file);
    expect(plan.profiles).toHaveLength(1);
    expect(plan.duplicates).toBe(1);
    await runImport(store, plan);
    expect(store.items().filter((i) => i.data.kind === 'profile').map((i) => (i.data as { fullName: string }).fullName)).toEqual(['An']);
    expect(planImport(store.items(), file).profiles).toHaveLength(0);
  });

  it('imports notes and 2FA keys, skipping identical notes', async () => {
    const store = newStore();
    const file: ParsedImport = { ...parsed([imp('Site', { totp: 'GEZDGNBVGY3TQOJQ' })]), notes: [{ name: 'Wifi', notes: 'x', favorite: false, categoryName: null }, { name: 'Wifi', notes: 'x', favorite: false, categoryName: null }] };
    const plan = planImport(store.items(), file);
    expect(plan.notes).toHaveLength(1);
    await runImport(store, plan);
    expect(store.items().filter((i) => i.data.kind === 'note')).toHaveLength(1);
    expect((store.items().find((i) => i.data.kind === 'login')!.data as LoginData).totp).toBe('GEZDGNBVGY3TQOJQ');
    expect(planImport(store.items(), file).notes).toHaveLength(0);
  });

  it('re-import adds a 2FA key to an existing duplicate that lacks one', async () => {
    const store = newStore();
    await runImport(store, planImport(store.items(), parsed([imp('Site'), imp('Other', { totp: 'AAAAAAAA' })])));
    const file = parsed([imp('Site', { totp: 'GEZDGNBVGY3TQOJQ' }), imp('Other', { totp: 'BBBBBBBB' })]);
    const plan = planImport(store.items(), file);
    expect(plan.logins).toHaveLength(0);
    expect(plan.duplicates).toBe(2);
    expect(plan.totpAdds.map((a) => a.name)).toEqual(['Site']); // an existing key is never overwritten
    expect(await runImport(store, plan)).toEqual({ imported: 0, updated: 1, failed: [] });
    const byName = new Map(store.items().filter((i) => isLogin(i.data)).map((i) => [(i.data as LoginData).name, i.data as LoginData]));
    expect(byName.get('Site')!.totp).toBe('GEZDGNBVGY3TQOJQ');
    expect(byName.get('Other')!.totp).toBe('AAAAAAAA');
    expect(planImport(store.items(), file).totpAdds).toEqual([]);
  });

  it('progress reports every item', async () => {
    const store = newStore();
    const seen: [number, number][] = [];
    await runImport(store, planImport([], parsed([imp('A', { categoryName: 'C' }), imp('B')])), (d, t) => seen.push([d, t]));
    expect(seen).toEqual([[1, 3], [2, 3], [3, 3]]);
  });
});

describe('prepareImport', () => {
  it('re-import after a lost response creates no duplicate', async () => {
    const srv = new FakeServer();
    const key = generateKey();
    let dropNext = false;
    const api = new ApiClient('http://api.test', async () => 'tok', async (input, init) => {
      const res = await srv.fetch(input, init);
      if (dropNext && init?.method === 'PUT') {
        dropNext = false;
        throw new TypeError('network connection lost'); // the server stored it, the client never heard
      }
      return res;
    });
    const store = new VaultStore(api, 'u1', key);
    const file = parsed([imp('A'), imp('B'), imp('C')]);
    const plan = await prepareImport(store, file);
    let n = 0;
    const res = await runImport(store, plan, () => {
      if (++n === 1) dropNext = true; // the second PUT (B) loses its response
    });
    expect(res.failed.map((f) => f.name)).toEqual(['B']);
    const again = await prepareImport(store, file);
    expect(again.logins).toHaveLength(0);
    expect(again.duplicates).toBe(3);
  });

  it('sees items added on another device since the last sync', async () => {
    const srv = new FakeServer();
    const key = generateKey();
    const api = new ApiClient('http://api.test', async () => 'tok', srv.fetch);
    const a = new VaultStore(api, 'u1', key);
    const b = new VaultStore(api, 'u1', key);
    await runImport(a, await prepareImport(a, parsed([imp('A')])));
    expect((await prepareImport(b, parsed([imp('A')]))).duplicates).toBe(1);
  });

  it('tags, custom fields, the archive flag and cards survive export → import into another vault', async () => {
    const { buildPlainExport, plainExportToImport, parseExportJson } = await import('./exporter');
    const a = newStore();
    await a.save(null, { kind: 'category', name: 'Tài chính' });
    const cat = a.items()[0]!.id;
    await a.save(null, { kind: 'login', name: 'Bank', urls: [{ url: 'https://bank.example', match: 'domain' }], username: 'an', password: 'pw-1', notes: '', categoryId: cat, favorite: false, passwordUpdatedAt: null, tags: ['Tài chính', 'gia đình'], fields: [{ label: 'PIN', value: '904512', type: 'hidden' }], archived: true });
    await a.save(null, { kind: 'note', name: 'Wifi', notes: 'x', categoryId: null, favorite: false, tags: ['nhà'] });
    await a.save(null, { kind: 'card', name: 'Visa', cardholder: 'NGUYEN VAN AN', number: '4111111111111111', expMonth: '03', expYear: '2031', cvv: '737', notes: 'thẻ phụ', categoryId: cat, favorite: true, fields: [{ label: 'Hotline', value: '1900 0000', type: 'text' }] });
    await a.save(null, { kind: 'login', name: 'Plain', urls: [], username: 'u', password: 'p', notes: 'n', categoryId: null, favorite: false, passwordUpdatedAt: null });

    const file = JSON.stringify(buildPlainExport(a.items()));
    const parsedFile = plainExportToImport(parseExportJson(file) as never);
    const b = newStore();
    const res = await runImport(b, await prepareImport(b, parsedFile));
    expect(res).toMatchObject({ imported: 4, failed: [] });
    const byName = (n: string) => b.items().find((i) => (i.data as { name: string }).name === n)!.data;
    expect(byName('Bank')).toMatchObject({ tags: ['Tài chính', 'gia đình'], fields: [{ label: 'PIN', value: '904512', type: 'hidden' }], archived: true });
    expect(byName('Wifi')).toMatchObject({ kind: 'note', tags: ['nhà'] });
    expect(byName('Visa')).toMatchObject({ kind: 'card', cardholder: 'NGUYEN VAN AN', number: '4111111111111111', expMonth: '03', expYear: '2031', cvv: '737', notes: 'thẻ phụ', favorite: true, fields: [{ label: 'Hotline', value: '1900 0000', type: 'text' }] });
    expect((byName('Visa') as { categoryId: string }).categoryId).toBe(b.items().find((i) => i.data.kind === 'category')!.id);
    // An item that used none of the new features comes out with the old shape.
    expect(Object.keys(byName('Plain')).sort()).toEqual(['categoryId', 'favorite', 'kind', 'name', 'notes', 'password', 'passwordUpdatedAt', 'urls', 'username']);
    // Importing the same file again creates nothing.
    expect((await prepareImport(b, parsedFile)).duplicates).toBe(4);
  });

  it('a file from before cards, tags and fields existed still imports, and a vault without cards exports no cards key', async () => {
    const { buildPlainExport, plainExportToImport, parseExportJson } = await import('./exporter');
    const old = JSON.stringify({
      format: 'my-password-export', version: 1, encrypted: false, exportedAt: '2026-11-01T00:00:00.000Z',
      categories: [], logins: [{ name: 'Old', urls: [{ url: 'https://old.example', match: 'domain' }], username: 'u', password: 'p', notes: '', favorite: false, passwordUpdatedAt: null, category: null }],
    });
    const p = plainExportToImport(parseExportJson(old) as never);
    expect(p.cards).toEqual([]);
    expect(p.logins[0]).not.toHaveProperty('tags');
    const s = newStore();
    await runImport(s, await prepareImport(s, p));
    expect('cards' in buildPlainExport(s.items())).toBe(false);
  });
});
