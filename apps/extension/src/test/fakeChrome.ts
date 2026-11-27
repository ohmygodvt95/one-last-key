// Minimal chrome.* stand-in for unit tests of service-worker logic.
type Area = { data: Record<string, unknown>; get(keys: string[] | string): Promise<Record<string, unknown>>; set(v: Record<string, unknown>): Promise<void>; remove(keys: string[] | string): Promise<void> };

function area(): Area {
  const a: Area = {
    data: {},
    async get(keys) {
      const out: Record<string, unknown> = {};
      for (const k of Array.isArray(keys) ? keys : [keys]) if (k in a.data) out[k] = structuredClone(a.data[k]);
      return out;
    },
    async set(v) {
      Object.assign(a.data, structuredClone(v));
    },
    async remove(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) delete a.data[k];
    },
  };
  return a;
}

export function installFakeChrome() {
  const fake = {
    storage: { local: area(), session: area() },
    runtime: {
      id: 'test',
      getURL: (p: string) => `chrome-extension://test/${p}`,
      broadcast: [] as unknown[],
      async sendMessage(msg: unknown) {
        fake.runtime.broadcast.push(msg);
      },
    },
    alarms: {
      all: {} as Record<string, { when?: number; periodInMinutes?: number }>,
      async create(name: string, info: { when?: number; periodInMinutes?: number }) {
        fake.alarms.all[name] = info;
      },
      async clear(name: string) {
        delete fake.alarms.all[name];
        return true;
      },
    },
    offscreen: {
      open: [] as { url: string; reasons: string[] }[],
      async createDocument(d: { url: string; reasons: string[]; justification: string }) {
        if (fake.offscreen.open.length) throw new Error('Only a single offscreen document may be created.');
        fake.offscreen.open.push({ url: d.url, reasons: d.reasons });
      },
      async closeDocument() {
        if (!fake.offscreen.open.length) throw new Error('No current offscreen document.');
        fake.offscreen.open.length = 0;
      },
    },
    windows: {
      created: [] as { url?: string; type?: string }[],
      async create(d: { url?: string; type?: string }) {
        fake.windows.created.push(d);
      },
    },
    action: {
      text: {} as Record<number, string>,
      icon: '',
      calls: [] as unknown[],
      async setBadgeText(d: { tabId?: number; text: string }) {
        fake.action.calls.push(d);
        if (d.tabId !== undefined) fake.action.text[d.tabId] = d.text;
      },
      async setTitle(d: unknown) {
        fake.action.calls.push(d);
      },
      async setIcon(d: { path: Record<string, string> }) {
        fake.action.icon = d.path['16'] ?? '';
      },
      popups: 0,
      failOpenPopup: false,
      async openPopup() {
        if (fake.action.failOpenPopup) throw new Error('no window');
        fake.action.popups++;
      },
      async setBadgeBackgroundColor() {},
      async setBadgeTextColor() {},
    },
    tabs: {
      list: [] as { id: number; url?: string }[],
      sent: [] as { tabId: number; msg: unknown; frameId?: number; documentId?: string }[],
      async sendMessage(tabId: number, msg: unknown, opts?: { frameId?: number; documentId?: string }): Promise<unknown> {
        fake.tabs.sent.push({ tabId, msg, frameId: opts?.frameId, ...(opts?.documentId ? { documentId: opts.documentId } : {}) });
        return { filledPassword: true };
      },
      onRemoved: { addListener() {} },
      async query() {
        return fake.tabs.list;
      },
      async get(id: number) {
        const t = fake.tabs.list.find((x) => x.id === id);
        if (!t) throw new Error('no tab');
        return t;
      },
    },
  };
  (globalThis as unknown as { chrome: unknown }).chrome = fake;
  return fake;
}
