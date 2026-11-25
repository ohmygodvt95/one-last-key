import { describe, expect, it } from 'vitest';
import { ApiClient, ApiError } from './api';
import { FakeServer } from './testing/fakeServer';

describe('ApiClient', () => {
  it('api client retries once after 401 with fresh token', async () => {
    const srv = new FakeServer();
    srv.expired.add('tok');
    const requested: (boolean | undefined)[] = [];
    const api = new ApiClient('http://api.test', async (o) => {
      requested.push(o?.forceRefresh);
      return o?.forceRefresh ? 'fresh-tok' : 'tok';
    }, srv.fetch);
    const acct = await api.getAccount();
    expect(acct.email).toBe('tok@x.com');
    expect(srv.calls).toBe(2);
    expect(requested).toEqual([undefined, true]);
  });

  it('gives up after a second 401', async () => {
    const srv = new FakeServer();
    srv.expired.add('tok');
    const api = new ApiClient('http://api.test', async () => 'tok', srv.fetch);
    await expect(api.getAccount()).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
    expect(srv.calls).toBe(2);
  });

  it('token failure becomes ApiError 401 session_expired', async () => {
    const srv = new FakeServer();
    const api = new ApiClient('http://api.test', async () => {
      throw new Error('Refresh token expired');
    }, srv.fetch);
    await expect(api.getAccount()).rejects.toMatchObject({ status: 401, code: 'session_expired' });
    expect(srv.calls).toBe(0);
  });

  it('token network failure stays a network error', async () => {
    const api = new ApiClient('http://api.test', async () => {
      throw new ApiError(0, 'network', null);
    }, new FakeServer().fetch);
    await expect(api.getAccount()).rejects.toMatchObject({ status: 0, code: 'network' });
  });

  it('waits and retries when rate limited (429), honouring Retry-After', async () => {
    const srv = new FakeServer();
    let limited = 2;
    const waits: number[] = [];
    const api = new ApiClient('http://api.test', async () => 'tok', async (input, init) => {
      if (limited-- > 0) return new Response(JSON.stringify({ error: 'rate_limited' }), { status: 429, headers: limited === 1 ? { 'Retry-After': '3' } : {} });
      return srv.fetch(input, init);
    }, { sleep: async (ms) => void waits.push(ms) });
    expect((await api.getAccount()).email).toBe('tok@x.com');
    expect(waits).toEqual([3000, 4000]); // Retry-After, then exponential backoff for attempt 2
  });

  it('gives up after repeated 429s', async () => {
    const api = new ApiClient('http://api.test', async () => 'tok', async () => new Response(JSON.stringify({ error: 'rate_limited' }), { status: 429 }), { sleep: async () => {} });
    await expect(api.getAccount()).rejects.toMatchObject({ status: 429, code: 'rate_limited' });
  });

  it('maps error body to ApiError code', async () => {
    const srv = new FakeServer();
    const api = new ApiClient('http://api.test/', async () => 'tok', srv.fetch);
    const err = await api.restoreItem('missing').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 404, code: 'not_found' });
  });

  it('network failure becomes ApiError with status 0', async () => {
    const api = new ApiClient('http://api.test', async () => 'tok', async () => {
      throw new TypeError('fetch failed');
    });
    await expect(api.getAccount()).rejects.toMatchObject({ status: 0, code: 'network' });
  });
});
