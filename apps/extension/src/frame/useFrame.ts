import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import type { MenuKeyMsg } from '../background/content';
import { MENU_KEYS, type MenuKey } from '../content/keys';
import { VAULT_CHANGED } from '../shared/messages';

/** Tells the content script how tall the frame's content is. */
export function useReportHeight(ref: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const send = () => window.parent.postMessage({ type: 'mp-resize', height: Math.ceil(el.getBoundingClientRect().height) }, '*');
    send();
    const ro = new ResizeObserver(send);
    ro.observe(el);
    return () => ro.disconnect();
  });
}

/**
 * Messages from the service worker to this frame. Keys typed in the page arrive only this way:
 * the frame never listens for keys on `window.postMessage`, which the page could send too.
 * Anything not sent by the service worker itself, or without this menu's token, is ignored.
 */
export function useBackgroundMessages(token: string, on: { key?: (key: MenuKey) => void; vaultChanged?: () => void }) {
  const handlers = useRef(on);
  handlers.current = on;
  useEffect(() => {
    const listener = (msg: unknown, sender: chrome.runtime.MessageSender) => {
      if (sender.id !== chrome.runtime.id || sender.tab || typeof msg !== 'object' || !msg) return;
      const m = msg as Partial<MenuKeyMsg> | { type: typeof VAULT_CHANGED };
      if (m.type === VAULT_CHANGED) handlers.current.vaultChanged?.();
      else if (m.type === 'menu:key' && m.token === token && m.key && MENU_KEYS.includes(m.key)) handlers.current.key?.(m.key);
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, [token]);
}

/** Runs `fn` every `ms` while `active` (a locked frame waiting to be unlocked elsewhere). */
export function usePoll(active: boolean, ms: number, fn: () => void) {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => latest.current(), ms);
    return () => clearInterval(id);
  }, [active, ms]);
}
