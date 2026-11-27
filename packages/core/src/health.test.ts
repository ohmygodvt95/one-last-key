import { describe, expect, it, vi } from 'vitest';
import { analyzeHealth, pwnedCount } from './health';
import type { LoginData, VaultItem } from './items';

const NOW = new Date('2026-11-26T00:00:00Z');
const login = (id: string, password: string, over: Partial<LoginData> = {}, deletedAt: string | null = null): VaultItem => ({
  id, revision: 1, deletedAt,
  data: { kind: 'login', name: id, urls: [{ url: `https://${id}.com`, match: 'domain' }], username: 'u', password, notes: '', categoryId: null, favorite: false, passwordUpdatedAt: '2026-06-01T00:00:00Z', ...over },
});
const score = (pw: string) => (pw.length >= 16 ? 4 : pw.length >= 10 ? 3 : 1);

describe('analyzeHealth', () => {
  it('classifies weak, reused, old, insecure and missing', () => {
    const items = [
      login('strong', 'Correct-Horse-9-Battery'),
      login('weak', 'abc123'),
      login('reuse1', 'Same-Password-Here-1'),
      login('reuse2', 'Same-Password-Here-1'),
      login('old', 'Another-Long-Pass-77', { passwordUpdatedAt: '2025-01-01T00:00:00Z' }),
      login('http', 'Yet-Another-Long-One', { urls: [{ url: 'http://http.com', match: 'domain' }] }),
      login('empty', ''),
      login('trashed', 'x', {}, '2026-01-01T00:00:00Z'),
      { id: 'n', revision: 1, deletedAt: null, data: { kind: 'note', name: 'note', notes: 'x' } } as VaultItem,
    ];
    const r = analyzeHealth(items, score, NOW);
    expect(r.total).toBe(7);
    expect(r.weak.map((i) => i.id)).toEqual(['weak']);
    expect(r.reused.map((g) => g.map((i) => i.id))).toEqual([['reuse1', 'reuse2']]);
    expect(r.old.map((i) => i.id)).toEqual(['old']);
    expect(r.insecureUrl.map((i) => i.id)).toEqual(['http']);
    expect(r.missing.map((i) => i.id)).toEqual(['empty']);
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThan(100);
  });

  it('a clean vault scores 100 and an empty vault is 100 too', () => {
    expect(analyzeHealth([login('a', 'Correct-Horse-9-Battery'), login('b', 'Other-Long-Pass-12345')], score, NOW).score).toBe(100);
    expect(analyzeHealth([], score, NOW).score).toBe(100);
  });

  it('unknown change date is not counted as old', () => {
    expect(analyzeHealth([login('a', 'Correct-Horse-9-Battery', { passwordUpdatedAt: null })], score, NOW).old).toEqual([]);
  });

  it('handles thousands of items quickly', () => {
    const many = Array.from({ length: 5000 }, (_, i) => login(`i${i}`, `Password-${i % 2500}-long-enough`));
    const t = performance.now();
    const r = analyzeHealth(many, score, NOW);
    expect(r.reused).toHaveLength(2500);
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe('analyzeHealth: Watchtower groups', () => {
  const at = (id: string, url: string, over: Partial<LoginData> = {}) => login(id, `Unique-Long-Password-${id}`, { urls: [{ url, match: 'domain' }], ...over });

  it('breached logins come from the breach results and cost a full point', () => {
    const items = [login('a', 'Correct-Horse-9-Battery'), login('b', 'Other-Long-Pass-12345')];
    const r = analyzeHealth(items, score, NOW, { breached: new Map([['b', 12], ['gone', 3]]) });
    expect(r.breached.map((i) => i.id)).toEqual(['b']);
    expect(r.score).toBe(50);
    expect(r.byItem.get('b')).toEqual(['breached']);
  });

  it('exact copies of one account are duplicates, not reuse', () => {
    const dup = { urls: [{ url: 'https://shop.example/login', match: 'domain' as const }], username: 'An' };
    const items = [
      login('d1', 'Same-Long-Password-1', dup),
      login('d2', 'Same-Long-Password-1', { ...dup, urls: [{ url: 'https://www.shop.example', match: 'host' }], username: 'an ' }),
      login('other', 'Different-Long-Pass-2', dup),
    ];
    const r = analyzeHealth(items, score, NOW);
    expect(r.duplicates.map((g) => g.map((i) => i.id))).toEqual([['d1', 'd2']]);
    expect(r.reused).toEqual([]);
    expect(r.score).toBe(100); // housekeeping, not a risk
    expect(r.byItem.get('d1')).toEqual(['duplicate']);
  });

  it('a password shared by different accounts is reuse even when one of them also has a copy', () => {
    const r = analyzeHealth([login('a', 'Same-Long-Password-1'), login('b', 'Same-Long-Password-1'), login('a2', 'Same-Long-Password-1', { name: 'a copy', urls: [{ url: 'https://a.com', match: 'domain' }] })], score, NOW);
    expect(r.reused.map((g) => g.map((i) => i.id))).toEqual([['a', 'b', 'a2']]);
    expect(r.duplicates.map((g) => g.map((i) => i.id))).toEqual([['a', 'a2']]);
  });

  it('logins on sites known to support TOTP are listed until they have a 2FA key', () => {
    const items = [at('gh', 'https://github.com/login'), at('gh2', 'https://gist.github.com', { totp: 'GEZDGNBVGY3TQOJQ' }), at('shop', 'https://shop.example')];
    const r = analyzeHealth(items, score, NOW);
    expect(r.twofa.map((i) => i.id)).toEqual(['gh']);
    expect(r.score).toBe(100);
  });

  it('ignored warnings are left out per item and per check, and counted', () => {
    const items = [
      login('weak', 'abc123', { healthIgnore: ['weak'] }),
      login('weak2', 'abc124', { healthIgnore: ['old'] }),
      login('r1', 'Same-Password-Here-1', { healthIgnore: ['reused'] }),
      login('r2', 'Same-Password-Here-1'),
      login('r3', 'Same-Password-Here-1'),
    ];
    const r = analyzeHealth(items, score, NOW, { breached: new Map([['weak', 5]]) });
    expect(r.weak.map((i) => i.id)).toEqual(['weak2']);
    expect(r.breached.map((i) => i.id)).toEqual(['weak']); // ignoring "weak" does not hide "breached"
    expect(r.reused.map((g) => g.map((i) => i.id))).toEqual([['r2', 'r3']]);
    expect(r.ignored).toBe(2);
    expect(r.byItem.get('weak')).toEqual(['breached']);
    expect(r.byItem.has('r1')).toBe(false);
  });

  it('a reuse group with a single member left after ignores disappears', () => {
    const r = analyzeHealth([login('r1', 'Same-Password-Here-1', { healthIgnore: ['reused'] }), login('r2', 'Same-Password-Here-1')], score, NOW);
    expect(r.reused).toEqual([]);
    expect(r.byItem.has('r2')).toBe(false);
    expect(r.score).toBe(100);
  });

  it('archived logins are not analysed at all', () => {
    const r = analyzeHealth([login('a', 'abc123', { archived: true }), login('b', 'Correct-Horse-9-Battery')], score, NOW);
    expect(r).toMatchObject({ total: 1, weak: [], score: 100 });
  });

  it('logins written before healthIgnore existed, or with a malformed one, are analysed normally', () => {
    const r = analyzeHealth([login('a', 'abc123', { healthIgnore: 'weak' as never })], score, NOW);
    expect(r.weak).toHaveLength(1);
  });
});

describe('pwnedCount', () => {
  it('sends only the first 5 SHA-1 hex characters and reads the count', async () => {
    // SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe('https://api.pwnedpasswords.com/range/5BAA6');
      expect((init?.headers as Record<string, string>)['Add-Padding']).toBe('true');
      return new Response('003D68EB55068C33ACE09247EE4C639306B:3\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9659365\r\nFFFFF00000000000000000000000000000:0');
    });
    expect(await pwnedCount('password', f as unknown as typeof fetch)).toBe(9659365);
  });

  it('returns 0 when absent and ignores padding rows', async () => {
    const f = async () => new Response('1E4C9B93F3F0682250B6CF8331B7EE68FD9:0\r\n0000000000000000000000000000000000A:12');
    expect(await pwnedCount('password', f as unknown as typeof fetch)).toBe(0);
  });

  it('throws on HTTP errors', async () => {
    await expect(pwnedCount('x', (async () => new Response('', { status: 503 })) as unknown as typeof fetch)).rejects.toThrow();
  });
});
