import { decrypt, encrypt } from './crypto';
import { utf8Decode, utf8Encode } from './encoding';
import type { GeneratorOptions } from './generator';

export type UrlMatch = 'domain' | 'host';

/** A field the person added themselves. `hidden` is shown masked; `url` is shown as a link. */
export type CustomFieldType = 'text' | 'hidden' | 'url';
export type CustomField = { label: string; value: string; type: CustomFieldType };

/**
 * Optional on every listed item kind (login, note, profile, card). Items written before these
 * existed simply lack the keys: always read them through tagsOf / fieldsOf / isArchived, and
 * write them through withExtras so an unused feature leaves no empty key behind.
 */
export type ItemExtras = {
  tags?: string[];
  fields?: CustomField[];
  /** Hidden from lists, search and fill suggestions, but kept. */
  archived?: boolean;
};

export const HEALTH_CHECKS = ['weak', 'reused', 'old', 'insecure', 'missing', 'breached', 'duplicate', 'twofa'] as const;
export type HealthCheckId = (typeof HEALTH_CHECKS)[number];

export type LoginData = ItemExtras & {
  kind: 'login';
  name: string;
  urls: { url: string; match: UrlMatch }[];
  username: string;
  password: string;
  notes: string;
  categoryId: string | null;
  favorite: boolean;
  passwordUpdatedAt: string | null;
  /** 2FA secret: base32 or otpauth://totp/ URI. */
  totp?: string;
  /** Previous passwords, newest first (max PASSWORD_HISTORY_MAX). */
  history?: { password: string; changedAt: string }[];
  /** Health warnings the person chose to ignore for this login. */
  healthIgnore?: HealthCheckId[];
};

export type CategoryData = { kind: 'category'; name: string };

export type NoteData = ItemExtras & { kind: 'note'; name: string; notes: string; categoryId: string | null; favorite: boolean };

export const PROFILE_FIELDS = ['fullName', 'email', 'phone', 'company', 'address1', 'address2', 'city', 'state', 'postalCode', 'country'] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

export type ProfileData = ItemExtras & { kind: 'profile'; name: string; categoryId: string | null } & Record<ProfileField, string>;

/** A payment card. `number` holds digits only; `expMonth` is "01"–"12", `expYear` four digits (either may be empty). */
export type CardData = ItemExtras & {
  kind: 'card';
  name: string;
  cardholder: string;
  number: string;
  expMonth: string;
  expYear: string;
  cvv: string;
  notes: string;
  categoryId: string | null;
  favorite: boolean;
};

/** Result of the automatic breach check, kept inside the encrypted settings item. */
export type BreachRecord = {
  /** When every password was last checked. */
  at: string;
  /** Items with a revision up to this one are covered by `hits`. */
  revision: number;
  /** Item id → how often its password appears in known breaches (only items with hits). */
  hits: Record<string, number>;
};

export type SettingsData = {
  kind: 'settings';
  neverSave: string[];
  generator: GeneratorOptions;
  autoLockMinutes: number;
  /** Automatic breach check; absent means on. */
  breachCheck?: boolean;
  breach?: BreachRecord;
  /** The guided tour of the web vault was finished or skipped; absent means not yet. */
  tourSeen?: true;
};

/** Item kinds this client does not understand are carried through untouched. */
export type UnknownData = { kind: string; [k: string]: unknown };

export type ItemData = LoginData | CategoryData | ProfileData | NoteData | CardData | SettingsData | UnknownData;

export type VaultItem = { id: string; revision: number; deletedAt: string | null; data: ItemData };

export const isLogin = (d: ItemData): d is LoginData => d.kind === 'login';
export const isCategory = (d: ItemData): d is CategoryData => d.kind === 'category';
export const isNote = (d: ItemData): d is NoteData => d.kind === 'note';
export const isProfile = (d: ItemData): d is ProfileData => d.kind === 'profile';
export const isCard = (d: ItemData): d is CardData => d.kind === 'card';
export const isSettings = (d: ItemData): d is SettingsData => d.kind === 'settings';

const itemAad = (userId: string, id: string) => `item:${userId}:${id}`;

export function encryptItem(vaultKey: Uint8Array, userId: string, id: string, data: ItemData): Promise<string> {
  return encrypt(vaultKey, utf8Encode(JSON.stringify(data)), itemAad(userId, id));
}

export async function decryptItem(vaultKey: Uint8Array, userId: string, id: string, payload: string): Promise<ItemData> {
  const data = JSON.parse(utf8Decode(await decrypt(vaultKey, payload, itemAad(userId, id))));
  if (!data || typeof data !== 'object' || typeof data.kind !== 'string') throw new Error('invalid item');
  return data as ItemData;
}

export function emptyLogin(): LoginData {
  return { kind: 'login', name: '', urls: [], username: '', password: '', notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null };
}

export function emptyProfile(): ProfileData {
  return { kind: 'profile', name: '', categoryId: null, fullName: '', email: '', phone: '', company: '', address1: '', address2: '', city: '', state: '', postalCode: '', country: '' };
}

export function emptyNote(): NoteData {
  return { kind: 'note', name: '', notes: '', categoryId: null, favorite: false };
}

export function emptyCard(): CardData {
  return { kind: 'card', name: '', cardholder: '', number: '', expMonth: '', expYear: '', cvv: '', notes: '', categoryId: null, favorite: false };
}

// --- Optional extras: tolerant readers, tidy writers ------------------------

export const TAG_MAX_LENGTH = 40;
export const TAGS_MAX = 30;
export const FIELDS_MAX = 50;

type Loose = { tags?: unknown; fields?: unknown; archived?: unknown; healthIgnore?: unknown };

/** Trims, drops empties and case-insensitive repeats, caps length and count. */
export function normalizeTags(tags: readonly unknown[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    if (typeof raw !== 'string') continue;
    const tag = raw.replace(/\s+/g, ' ').trim().slice(0, TAG_MAX_LENGTH);
    const key = tag.toLocaleLowerCase('vi');
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= TAGS_MAX) break;
  }
  return out;
}

/** An item's tags; [] for items from before tags existed or with a malformed value. */
export const tagsOf = (d: ItemData): string[] => {
  const v = (d as Loose).tags;
  return Array.isArray(v) ? normalizeTags(v) : [];
};

/** An item's custom fields; malformed entries are dropped, an unknown type reads as text. */
export function fieldsOf(d: ItemData): CustomField[] {
  const v = (d as Loose).fields;
  if (!Array.isArray(v)) return [];
  const out: CustomField[] = [];
  for (const f of v) {
    if (!f || typeof f !== 'object') continue;
    const { label, value, type } = f as Record<string, unknown>;
    if (typeof label !== 'string' || typeof value !== 'string') continue;
    out.push({ label, value, type: type === 'hidden' || type === 'url' ? type : 'text' });
    if (out.length >= FIELDS_MAX) break;
  }
  return out;
}

export const isArchived = (d: ItemData): boolean => (d as Loose).archived === true;

export const healthIgnores = (d: ItemData): HealthCheckId[] => {
  const v = (d as Loose).healthIgnore;
  return Array.isArray(v) ? HEALTH_CHECKS.filter((c) => v.includes(c)) : [];
};

/**
 * Sets the optional extras on a copy of `d`, removing a key whose value is empty/false so
 * items that do not use a feature keep the exact shape older clients wrote.
 */
export function withExtras<D extends ItemData>(d: D, extras: { tags?: readonly string[]; fields?: readonly CustomField[]; archived?: boolean; healthIgnore?: readonly HealthCheckId[] }): D {
  const out = { ...d } as Record<string, unknown>;
  const put = (k: string, v: unknown, keep: boolean) => {
    if (keep) out[k] = v;
    else delete out[k];
  };
  if (extras.tags !== undefined) {
    const tags = normalizeTags(extras.tags);
    put('tags', tags, tags.length > 0);
  }
  if (extras.fields !== undefined) {
    const fields = extras.fields.map((f) => ({ label: f.label.trim(), value: f.value, type: f.type })).filter((f) => f.label || f.value).slice(0, FIELDS_MAX);
    put('fields', fields, fields.length > 0);
  }
  if (extras.archived !== undefined) put('archived', true, extras.archived);
  if (extras.healthIgnore !== undefined) {
    const ids = HEALTH_CHECKS.filter((c) => extras.healthIgnore!.includes(c));
    put('healthIgnore', ids, ids.length > 0);
  }
  return out as D;
}

/** Every tag used by a live item, sorted, with how many live, unarchived items carry it. */
export function allTags(items: VaultItem[]): { tag: string; count: number }[] {
  const byKey = new Map<string, { tag: string; count: number }>();
  for (const i of items) {
    if (i.deletedAt || i.data.kind === 'category' || i.data.kind === 'settings') continue;
    for (const tag of tagsOf(i.data)) {
      const key = tag.toLocaleLowerCase('vi');
      const e = byKey.get(key) ?? { tag, count: 0 };
      if (!isArchived(i.data)) e.count++;
      byKey.set(key, e);
    }
  }
  return [...byKey.values()].sort((a, b) => a.tag.localeCompare(b.tag, 'vi', { sensitivity: 'base' }));
}

export const hasTag = (d: ItemData, tag: string): boolean => {
  const key = tag.toLocaleLowerCase('vi');
  return tagsOf(d).some((x) => x.toLocaleLowerCase('vi') === key);
};

/**
 * A copy to save as a new item: same content, the name marked as a copy, not a favourite,
 * not archived, and (for logins) without the password history or ignored warnings.
 */
export function duplicateItem<D extends ItemData>(d: D, copyName: (name: string) => string): D {
  const out = { ...d } as Record<string, unknown>;
  out.name = copyName(typeof out.name === 'string' ? out.name : '');
  if ('favorite' in out) out.favorite = false;
  delete out.archived;
  delete out.history;
  delete out.healthIgnore;
  return out as D;
}
