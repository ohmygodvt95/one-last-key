import { describe, expect, it } from 'vitest';
import { buildPlainExport, decryptExport, encryptExport, parseExportJson, plainExportToImport } from './exporter';
import { ImportFormatError, detectAndParse } from './importers';
import type { LoginData, VaultItem } from './items';
import { WrongPasswordError } from './vault';

const FAST = { memoryKiB: 1024, iterations: 1, parallelism: 1 };
const login = (id: string, over: Partial<LoginData> = {}, deletedAt: string | null = null): VaultItem => ({
  id, revision: 1, deletedAt,
  data: { kind: 'login', name: id, urls: [{ url: `https://${id}.com`, match: 'domain' }], username: `${id}-user`, password: `${id}-pw`, notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null, ...over },
});
const items: VaultItem[] = [
  { id: 'c1', revision: 1, deletedAt: null, data: { kind: 'category', name: 'Ngân hàng' } },
  { id: 'c2', revision: 1, deletedAt: '2026-01-01T00:00:00Z', data: { kind: 'category', name: 'Old' } },
  login('bank', { categoryId: 'c1', favorite: true, notes: 'dòng 1\ndòng 2' }),
  login('mail'),
  login('trashed', {}, '2026-01-01T00:00:00Z'),
  login('orphan', { categoryId: 'gone' }),
  { id: 's', revision: 1, deletedAt: null, data: { kind: 'settings', neverSave: [] } },
];
const NOW = new Date('2026-11-25T10:00:00Z');

describe('exporter', () => {
  it('plain export excludes trash and settings and maps category names', () => {
    const e = buildPlainExport(items, NOW);
    expect(e).toMatchObject({ format: 'my-password-export', version: 1, encrypted: false, exportedAt: '2026-11-25T10:00:00.000Z' });
    expect(e.categories).toEqual([{ id: 'c1', name: 'Ngân hàng' }]);
    expect(e.logins.map((l) => l.name)).toEqual(['bank', 'mail', 'orphan']);
    expect(e.logins[0]).toMatchObject({ category: 'Ngân hàng', favorite: true, notes: 'dòng 1\ndòng 2', username: 'bank-user' });
    expect(e.logins[2]!.category).toBeNull();
    expect(e.logins[0]).not.toHaveProperty('kind');
    expect(e.logins[0]).not.toHaveProperty('categoryId');
  });

  it('encrypted roundtrip', async () => {
    const plain = buildPlainExport(items, NOW);
    const enc = await encryptExport(plain, 'export password 1', FAST);
    expect(enc).toMatchObject({ format: 'my-password-export', version: 1, encrypted: true });
    expect(enc.kdf.memoryKiB).toBe(1024);
    expect(await decryptExport(enc, 'export password 1')).toEqual(plain);
  });

  it('default kdf matches master password parameters', async () => {
    const enc = await encryptExport(buildPlainExport([], NOW), 'x'.repeat(12));
    expect(enc.kdf).toMatchObject({ memoryKiB: 65536, iterations: 3, parallelism: 4 });
  });

  it('wrong password fails', async () => {
    const enc = await encryptExport(buildPlainExport(items, NOW), 'export password 1', FAST);
    await expect(decryptExport(enc, 'nope')).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('ciphertext does not contain plaintext', async () => {
    const json = JSON.stringify(await encryptExport(buildPlainExport(items, NOW), 'export password 1', FAST));
    for (const s of ['bank-user', 'bank-pw', 'Ngân hàng', 'mail-pw']) expect(json).not.toContain(s);
  });

  it('parses both forms and rejects unknown version', async () => {
    const plain = buildPlainExport(items, NOW);
    expect(parseExportJson(JSON.stringify(plain))).toEqual(plain);
    const enc = await encryptExport(plain, 'export password 1', FAST);
    expect(parseExportJson(JSON.stringify(enc))).toEqual(enc);
    expect(() => parseExportJson(JSON.stringify({ ...plain, version: 2 }))).toThrow(expect.objectContaining({ code: 'unsupported_version' }));
  });

  it('accepts files that start with a BOM or whitespace', async () => {
    const enc = await encryptExport(buildPlainExport(items, NOW), 'export password 1', FAST);
    expect(parseExportJson('\uFEFF\n' + JSON.stringify(enc))).toEqual(enc);
  });

  it('rejects encrypted files with unreasonable or malformed KDF parameters', async () => {
    const enc = await encryptExport(buildPlainExport(items, NOW), 'export password 1', FAST);
    for (const kdf of [{ ...enc.kdf, iterations: 1e9 }, { ...enc.kdf, memoryKiB: 64 * 1024 * 1024 }, { ...enc.kdf, parallelism: 'x' }, { ...enc.kdf, memoryKiB: undefined }]) {
      expect(() => parseExportJson(JSON.stringify({ ...enc, kdf })), JSON.stringify(kdf)).toThrow(expect.objectContaining({ code: 'unknown_format' }));
    }
  });

  it('rejects garbage json', () => {
    expect(() => parseExportJson('{not json')).toThrow(expect.objectContaining({ code: 'invalid_json' }));
    expect(() => parseExportJson('{"hello":1}')).toThrow(expect.objectContaining({ code: 'unknown_format' }));
    expect(() => parseExportJson(JSON.stringify({ format: 'my-password-export', version: 1, encrypted: false, logins: 'x' }))).toThrow(ImportFormatError);
  });

  it('plain export converts back to import', () => {
    const r = plainExportToImport(buildPlainExport(items, NOW));
    expect(r.source).toBe('my-password');
    expect(r.categories).toEqual(['Ngân hàng']);
    expect(r.logins[0]).toEqual({ name: 'bank', url: 'https://bank.com', urls: [{ url: 'https://bank.com', match: 'domain' }], username: 'bank-user', password: 'bank-pw', notes: 'dòng 1\ndòng 2', favorite: true, categoryName: 'Ngân hàng', passwordUpdatedAt: null });
  });

  it('detectAndParse reads plain exports and flags encrypted ones', async () => {
    const plain = buildPlainExport(items, NOW);
    expect(detectAndParse(JSON.stringify(plain)).logins).toHaveLength(3);
    const enc = await encryptExport(plain, 'export password 1', FAST);
    expect(() => detectAndParse(JSON.stringify(enc))).toThrow(expect.objectContaining({ code: 'encrypted' }));
  });

  it('profiles roundtrip through export and import', async () => {
    const profile = { kind: 'profile', name: 'Nhà', fullName: 'Nguyễn Văn An', email: 'an@x.vn', phone: '0912', company: '', address1: '1 Lê Lợi', address2: '', city: 'Quận 1', state: 'TP Hồ Chí Minh', postalCode: '700000', country: 'Việt Nam', categoryId: 'c1' };
    const withProfile: VaultItem[] = [...items, { id: 'pr', revision: 1, deletedAt: null, data: profile }];
    const e = buildPlainExport(withProfile, NOW);
    expect(e.profiles).toEqual([{ ...profile, kind: undefined, categoryId: undefined, category: 'Ngân hàng' }].map(({ kind: _k, categoryId: _c, ...rest }) => rest));
    const back = plainExportToImport(JSON.parse(JSON.stringify(e)));
    expect(back.profiles).toEqual([{ ...profile, categoryName: 'Ngân hàng', categoryId: undefined, kind: undefined }].map(({ kind: _k, categoryId: _c, ...rest }) => rest));
    // Older exports without profiles still parse.
    const { profiles: _p, ...old } = e;
    expect(plainExportToImport(old as never).profiles).toEqual([]);
  });

  it('notes, 2FA keys and password history survive export and import', () => {
    const rich: VaultItem[] = [
      login('totp', { totp: 'GEZDGNBVGY3TQOJQ', history: [{ password: 'old-pw', changedAt: '2026-01-01T00:00:00Z' }] }),
      { id: 'note', revision: 1, deletedAt: null, data: { kind: 'note', name: 'Wifi', notes: 'pass: 123', categoryId: 'c1', favorite: true } },
      items[0]!,
    ];
    const back = plainExportToImport(JSON.parse(JSON.stringify(buildPlainExport(rich, NOW))));
    expect(back.logins[0]).toMatchObject({ totp: 'GEZDGNBVGY3TQOJQ', history: [{ password: 'old-pw', changedAt: '2026-01-01T00:00:00Z' }] });
    expect(back.notes).toEqual([{ name: 'Wifi', notes: 'pass: 123', favorite: true, categoryName: 'Ngân hàng' }]);
  });

  it('own exports keep every url and its match type', () => {
    const multi = buildPlainExport([login('m', { urls: [{ url: 'https://a.com', match: 'domain' }, { url: 'https://b.com', match: 'host' }] })], NOW);
    const r = plainExportToImport(multi);
    expect(r.logins[0]!.url).toBe('https://a.com');
    expect(r.logins[0]!.urls).toEqual([
      { url: 'https://a.com', match: 'domain' },
      { url: 'https://b.com', match: 'host' },
    ]);
  });
});
