import { describe, expect, it, vi } from 'vitest';
import { installFakeChrome } from '../test/fakeChrome';

describe('message routing', () => {
  it('popup commands are refused from the in-page menu frame, auth callbacks only from callback.html', async () => {
    vi.resetModules();
    installFakeChrome();
    const { allowedFromSender } = await import('./router');
    const page = (path: string, tab = false) => ({ id: 'test', url: `chrome-extension://test/${path}`, ...(tab ? { tab: { id: 1 } } : {}) }) as chrome.runtime.MessageSender;
    expect(allowedFromSender({ type: 'reveal' }, page('popup.html'))).toBe(true);
    expect(allowedFromSender({ type: 'reveal' }, page('frame.html?frame=0', true))).toBe(false);
    expect(allowedFromSender({ type: 'frame:list' }, page('frame.html?frame=0', true))).toBe(true);
    expect(allowedFromSender({ type: 'authCallback' }, page('popup.html'))).toBe(false);
    expect(allowedFromSender({ type: 'authCallback' }, page('callback.html?code=x', true))).toBe(true);
    expect(allowedFromSender({ type: 'cs:hello' }, { id: 'test', url: 'https://x.example/', tab: { id: 1 } } as chrome.runtime.MessageSender)).toBe(true);
    expect(allowedFromSender({ type: 'reveal' }, { id: 'test', url: 'https://x.example/', tab: { id: 1 } } as chrome.runtime.MessageSender)).toBe(false);
    expect(allowedFromSender({ type: 'offscreen:done' }, page('offscreen.html'))).toBe(true);
    expect(allowedFromSender({ type: 'offscreen:done' }, page('frame.html', true))).toBe(false);
    expect(allowedFromSender({ type: 'reveal' }, page('offscreen.html'))).toBe(false);
    expect(allowedFromSender({ type: 'cs:menuKey' }, page('frame.html', true))).toBe(false);
    expect(allowedFromSender({ type: 'cs:hello' }, { id: 'other-extension', url: 'https://x.example/' } as chrome.runtime.MessageSender)).toBe(false);
  });
});
