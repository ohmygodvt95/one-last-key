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
    runtime: { id: 'test', getURL: (p: string) => `chrome-extension://test/${p}` },
    tabs: {
      sent: [] as { tabId: number; msg: unknown; frameId?: number; documentId?: string }[],
      async sendMessage(tabId: number, msg: unknown, opts?: { frameId?: number; documentId?: string }) {
        fake.tabs.sent.push({ tabId, msg, frameId: opts?.frameId, ...(opts?.documentId ? { documentId: opts.documentId } : {}) });
        return { filledPassword: true };
      },
      onRemoved: { addListener() {} },
      async query() {
        return [];
      },
    },
  };
  (globalThis as unknown as { chrome: unknown }).chrome = fake;
  return fake;
}
