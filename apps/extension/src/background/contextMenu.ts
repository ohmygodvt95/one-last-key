import { getLocal } from './storage';
import { generatePassword } from './vault';

/** Right-click menu: generate a password into the clicked field, or open the web vault. */
export async function handleContextMenu(info: chrome.contextMenus.OnClickData, tab?: chrome.tabs.Tab): Promise<void> {
  if (info.menuItemId === 'mp-open') {
    const { config } = await getLocal('config');
    if (config?.webUrl) await chrome.tabs.create({ url: config.webUrl });
    return;
  }
  if (info.menuItemId === 'mp-generate' && tab?.id !== undefined) {
    const password = await generatePassword();
    await chrome.tabs.sendMessage(tab.id, { type: 'fillGenerated', password }, { frameId: info.frameId ?? 0 }).catch(() => {});
  }
}
