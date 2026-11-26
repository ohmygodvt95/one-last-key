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
