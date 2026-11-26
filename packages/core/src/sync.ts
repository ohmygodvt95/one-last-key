import { ApiError, type ApiClient, type RemoteItem } from './api';
import { type ItemData, type VaultItem, decryptItem, encryptItem } from './items';

export const CONFLICT_SUFFIX = ' (bản xung đột)';

type Entry = { revision: number; deletedAt: string | null; data: ItemData | null };

/** Decrypted, in-memory view of one user's vault, kept in step with the server. */
export class VaultStore {
  revision = 0;
  errors: { id: string; error: string }[] = [];
  private entries = new Map<string, Entry>();
  /** Last ciphertext row per item, kept so the store can be persisted and restored. */
  private rows = new Map<string, RemoteItem>();
  private listeners = new Set<() => void>();

  constructor(private api: ApiClient, private userId: string, private vaultKey: Uint8Array) {}

  items(): VaultItem[] {
    const out: VaultItem[] = [];
    for (const [id, e] of this.entries) if (e.data) out.push({ id, revision: e.revision, deletedAt: e.deletedAt, data: e.data });
    return out;
  }

  get(id: string): VaultItem | undefined {
    return this.items().find((i) => i.id === id);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  private async apply(r: RemoteItem) {
    this.rows.set(r.id, r);
    this.errors = this.errors.filter((e) => e.id !== r.id);
    if (r.purged) {
      this.entries.set(r.id, { revision: r.revision, deletedAt: r.deletedAt, data: null });
      return;
    }
    try {
      const data = await decryptItem(this.vaultKey, this.userId, r.id, r.data);
      this.entries.set(r.id, { revision: r.revision, deletedAt: r.deletedAt, data });
    } catch {
      this.entries.set(r.id, { revision: r.revision, deletedAt: r.deletedAt, data: null });
      this.errors.push({ id: r.id, error: 'decrypt_failed' });
    }
  }

  /** Ciphertext-only state, safe to persist (e.g. chrome.storage.local). */
  snapshot(): { revision: number; rows: RemoteItem[] } {
    return { revision: this.revision, rows: [...this.rows.values()] };
  }

  /** Rebuilds the decrypted view from a snapshot without touching the network. */
  async loadSnapshot(s: { revision: number; rows: RemoteItem[] }): Promise<void> {
    for (const r of s.rows) await this.apply(r);
    this.revision = Math.max(this.revision, s.revision);
    this.emit();
  }

  async sync(): Promise<void> {
    const res = await this.api.sync(this.revision);
    for (const r of res.items) {
      // Skip rows older than what a local write already applied.
      const known = this.entries.get(r.id);
      if (known && known.revision >= r.revision) continue;
      await this.apply(r);
    }
    this.revision = Math.max(this.revision, res.revision);
    this.emit();
  }

  private async put(id: string, data: ItemData, base: number): Promise<VaultItem> {
    const r = await this.api.putItem(id, await encryptItem(this.vaultKey, this.userId, id, data), base);
    // Only sync() advances this.revision: a write's revision may be ahead of
    // changes made elsewhere that this store has not pulled yet.
    await this.apply(r);
    return this.get(id)!;
  }

  /** Creates (id null) or updates an item. Pass the revision the edit started
   * from as baseRevision; otherwise the currently cached one is used. On a
   * conflict the server copy wins and the local edit is saved as a new
   * "(bản xung đột)" item, which is returned. */
  async save(id: string | null, data: ItemData, baseRevision?: number): Promise<VaultItem> {
    const itemId = id ?? crypto.randomUUID();
    const base = id ? (baseRevision ?? this.entries.get(id)?.revision ?? 0) : 0;
    const before = id ? this.entries.get(id)?.data : undefined;
    try {
      const saved = await this.put(itemId, data, base);
      this.emit();
      return saved;
    } catch (e) {
      if (!(e instanceof ApiError) || e.code !== 'conflict') throw e;
      const server = (e.body as { item?: RemoteItem }).item;
      if (server) await this.apply(server);
      // Settings are a single record: re-apply only the fields this edit changed on top of
      // the newer server copy (other devices' changes to other settings survive).
      if (data.kind === 'settings' && server && !server.purged) {
        const current = (this.entries.get(itemId)?.data ?? {}) as Record<string, unknown>;
        const mine = data as Record<string, unknown>;
        const prev = (before ?? {}) as Record<string, unknown>;
        const changed = Object.keys(mine).filter((k) => JSON.stringify(mine[k]) !== JSON.stringify(prev[k]));
        const merged = { ...current, ...Object.fromEntries(changed.map((k) => [k, mine[k]])) } as ItemData;
        const saved = await this.put(itemId, merged, server.revision);
        this.emit();
        return saved;
      }
      const raw = (data as { name?: unknown }).name;
      const name = typeof raw === 'string' ? raw : '';
      const copy = await this.put(crypto.randomUUID(), { ...data, name: name + CONFLICT_SUFFIX }, 0);
      this.emit();
      return copy;
    }
  }

  private async mutate(call: Promise<RemoteItem>) {
    await this.apply(await call);
    this.emit();
  }

  remove = (id: string) => this.mutate(this.api.deleteItem(id));
  restore = (id: string) => this.mutate(this.api.restoreItem(id));
  purge = (id: string) => this.mutate(this.api.deleteItem(id, true));
}
