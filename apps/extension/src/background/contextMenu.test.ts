import { describe, expect, it, vi } from 'vitest';
import { installFakeChrome } from '../test/fakeChrome';

describe('context menu', () => {
  it('"generate & fill" sends a strong password to the clicked frame only', async () => {
    vi.resetModules();
    const chromeFake = installFakeChrome();
    const { handleContextMenu } = await import('./contextMenu');
    await handleContextMenu({ menuItemId: 'mp-generate', frameId: 3, editable: true, pageUrl: 'https://x.example' } as chrome.contextMenus.OnClickData, { id: 9 } as chrome.tabs.Tab);
    expect(chromeFake.tabs.sent).toHaveLength(1);
    const sent = chromeFake.tabs.sent[0]!;
    expect(sent).toMatchObject({ tabId: 9, frameId: 3, msg: { type: 'fillGenerated' } });
    expect((sent.msg as { password: string }).password).toHaveLength(20);
  });
});
