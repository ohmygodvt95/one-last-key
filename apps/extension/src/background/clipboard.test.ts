import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeChrome } from '../test/fakeChrome';

describe('clipboard auto-clear', () => {
  let fake: ReturnType<typeof installFakeChrome>;
  let clip: typeof import('./clipboard');
  beforeEach(async () => {
    vi.resetModules();
    fake = installFakeChrome();
    clip = await import('./clipboard');
  });

  it('is scheduled 30 seconds after a copy, and a newer copy restarts the clock', async () => {
    await clip.scheduleClipboardClear(1_000);
    expect(fake.alarms.all).toEqual({ 'clipboard-clear': { when: 31_000 } });
    await clip.scheduleClipboardClear(5_000);
    expect(fake.alarms.all).toEqual({ 'clipboard-clear': { when: 35_000 } });
  });

  it('is called off when the popup already dealt with it', async () => {
    await clip.scheduleClipboardClear(1_000);
    await clip.cancelClipboardClear();
    expect(fake.alarms.all).toEqual({});
  });

  it('runs in a clipboard-only offscreen document, one at a time', async () => {
    await clip.clearClipboardNow();
    expect(fake.offscreen.open).toEqual([{ url: 'offscreen.html', reasons: ['CLIPBOARD'] }]);
    await clip.clearClipboardNow();
    expect(fake.offscreen.open).toHaveLength(1);
    await clip.closeClipboardHelper();
    expect(fake.offscreen.open).toHaveLength(0);
  });
});
