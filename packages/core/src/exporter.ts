import { type KdfParams, decrypt, deriveMasterKey, encrypt, newKdfParams, DecryptError } from './crypto';
import { utf8Decode, utf8Encode } from './encoding';
import { ImportFormatError, type ImportedCard, type ImportedExtras, type ImportedNote, type ImportedProfile, type ParsedImport, registerJsonImporter } from './importers';
import { type CardData, type ItemData, type LoginData, type NoteData, PROFILE_FIELDS, type ProfileData, type VaultItem, fieldsOf, isArchived, isCard, isCategory, isLogin, isNote, isProfile, tagsOf } from './items';
import { WrongPasswordError } from './vault';

export const EXPORT_FORMAT = 'my-password-export';
export const EXPORT_VERSION = 1;

export type ExportedLogin = Omit<LoginData, 'kind' | 'categoryId'> & { category: string | null };

export type ExportedProfile = Omit<ProfileData, 'kind' | 'categoryId'> & { category: string | null };

export type PlainExport = {
  format: typeof EXPORT_FORMAT;
  version: 1;
  encrypted: false;
  exportedAt: string;
  categories: { id: string; name: string }[];
  logins: ExportedLogin[];
  /** Absent in files from before profiles existed. */
  profiles?: ExportedProfile[];
  /** Absent in files from before notes existed. */
  notes?: (Omit<NoteData, 'kind' | 'categoryId'> & { category: string | null })[];
  /** Absent in files from before cards existed. */
  cards?: (Omit<CardData, 'kind' | 'categoryId'> & { category: string | null })[];
};

export type EncryptedExport = {
  format: typeof EXPORT_FORMAT;
  version: 1;
  encrypted: true;
  kdf: KdfParams;
  data: string;
};

const AAD = 'export:v1';

/** Live logins and categories only: no trash, no settings. Categories are referenced by name. */
export function buildPlainExport(items: VaultItem[], now = new Date()): PlainExport {
  const live = items.filter((i) => !i.deletedAt);
  const categories = live.filter((i) => isCategory(i.data)).map((i) => ({ id: i.id, name: (i.data as { name: string }).name }));
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const logins = live.filter((i) => isLogin(i.data)).map((i) => {
    const { kind: _kind, categoryId, ...rest } = i.data as LoginData;
    return { ...rest, category: (categoryId && names.get(categoryId)) || null };
  });
  const profiles = live.filter((i) => isProfile(i.data)).map((i) => {
    const { kind: _kind, categoryId, ...rest } = i.data as ProfileData;
    return { ...rest, category: (categoryId && names.get(categoryId)) || null };
  });
  const notes = live.filter((i) => isNote(i.data)).map((i) => {
    const { kind: _kind, categoryId, ...rest } = i.data as NoteData;
    return { ...rest, category: (categoryId && names.get(categoryId)) || null };
  });
  const cards = live.filter((i) => isCard(i.data)).map((i) => {
    const { kind: _kind, categoryId, ...rest } = i.data as CardData;
    return { ...rest, category: (categoryId && names.get(categoryId)) || null };
  });
  // Tags, custom fields and the archive flag travel inside each item. `cards` is left out of a
  // vault without cards so such a file is byte-for-byte what earlier versions wrote.
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, encrypted: false, exportedAt: now.toISOString(), categories, logins, profiles, notes, ...(cards.length ? { cards } : {}) };
}

export async function encryptExport(plain: PlainExport, password: string, kdfOverrides?: Partial<Omit<KdfParams, 'salt'>>): Promise<EncryptedExport> {
  const kdf = newKdfParams(kdfOverrides);
  const key = await deriveMasterKey(password, kdf);
  const data = await encrypt(key, utf8Encode(JSON.stringify(plain)), AAD);
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, encrypted: true, kdf, data };
}

export async function decryptExport(e: EncryptedExport, password: string): Promise<PlainExport> {
  const key = await deriveMasterKey(password, e.kdf);
  let text: string;
  try {
    text = utf8Decode(await decrypt(key, e.data, AAD));
  } catch (err) {
    if (err instanceof DecryptError) throw new WrongPasswordError();
    throw err;
  }
  const inner = parseExportJson(text);
  if (inner.encrypted) throw new ImportFormatError('unknown_format');
  return inner;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export function parseExportJson(text: string): PlainExport | EncryptedExport {
  let v: unknown;
  try {
    v = JSON.parse(text.replace(/^\uFEFF/, '').trim());
  } catch {
    throw new ImportFormatError('invalid_json');
  }
  if (!isObj(v) || v.format !== EXPORT_FORMAT) throw new ImportFormatError('unknown_format');
  if (v.version !== EXPORT_VERSION) throw new ImportFormatError('unsupported_version');
  if (v.encrypted === true) {
    const k = v.kdf;
    const int = (x: unknown, lo: number, hi: number) => typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;
    // The file chooses its own KDF cost: cap it so a crafted file cannot freeze the page.
    if (!isObj(k) || typeof k.salt !== 'string' || typeof v.data !== 'string' || !int(k.memoryKiB, 1024, 1024 * 1024) || !int(k.iterations, 1, 20) || !int(k.parallelism, 1, 16))
      throw new ImportFormatError('unknown_format');
    return v as EncryptedExport;
  }
  if (v.encrypted !== false || !Array.isArray(v.logins) || !Array.isArray(v.categories)) throw new ImportFormatError('unknown_format');
  for (const l of v.logins) if (!isObj(l) || typeof l.name !== 'string' || !Array.isArray(l.urls)) throw new ImportFormatError('unknown_format');
  return v as PlainExport;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Tags, custom fields and the archive flag of an exported item, read as tolerantly as from the vault. */
function extrasOf(x: unknown): ImportedExtras {
  const d = x as ItemData;
  const tags = tagsOf(d);
  const fields = fieldsOf(d);
  return { ...(tags.length ? { tags } : {}), ...(fields.length ? { fields } : {}), ...(isArchived(d) ? { archived: true } : {}) };
}

export function plainExportToImport(p: PlainExport): ParsedImport {
  const categories: string[] = [];
  const logins = p.logins.map((l) => {
    const urls = l.urls
      .filter((u) => u && typeof u.url === 'string')
      .map((u) => ({ url: u.url, match: u.match === 'host' ? ('host' as const) : ('domain' as const) }));
    const categoryName = typeof l.category === 'string' && l.category ? l.category : null;
    if (categoryName && !categories.includes(categoryName)) categories.push(categoryName);
    return {
      name: str(l.name),
      url: urls[0]?.url ?? '',
      urls,
      username: str(l.username),
      password: str(l.password),
      notes: str(l.notes),
      favorite: l.favorite === true,
      categoryName,
      passwordUpdatedAt: typeof l.passwordUpdatedAt === 'string' ? l.passwordUpdatedAt : null,
      ...(typeof l.totp === 'string' && l.totp ? { totp: l.totp } : {}),
      ...(Array.isArray(l.history)
        ? { history: l.history.filter((h) => h && typeof h.password === 'string' && typeof h.changedAt === 'string').map((h) => ({ password: h.password, changedAt: h.changedAt })) }
        : {}),
      ...extrasOf(l),
    };
  });
  const profiles = (Array.isArray(p.profiles) ? p.profiles : []).filter((x) => x && typeof x === 'object').map((x) => {
    const categoryName = typeof x.category === 'string' && x.category ? x.category : null;
    if (categoryName && !categories.includes(categoryName)) categories.push(categoryName);
    const out = { name: str(x.name), categoryName } as ImportedProfile;
    for (const f of PROFILE_FIELDS) out[f] = str(x[f]);
    return Object.assign(out, extrasOf(x));
  });
  const notes: ImportedNote[] = (Array.isArray(p.notes) ? p.notes : []).filter((x) => x && typeof x === 'object').map((x) => {
    const categoryName = typeof x.category === 'string' && x.category ? x.category : null;
    if (categoryName && !categories.includes(categoryName)) categories.push(categoryName);
    return { name: str(x.name), notes: str(x.notes), favorite: x.favorite === true, categoryName, ...extrasOf(x) };
  });
  const cards: ImportedCard[] = (Array.isArray(p.cards) ? p.cards : []).filter((x) => x && typeof x === 'object').map((x) => {
    const categoryName = typeof x.category === 'string' && x.category ? x.category : null;
    if (categoryName && !categories.includes(categoryName)) categories.push(categoryName);
    return { name: str(x.name), cardholder: str(x.cardholder), number: str(x.number).replace(/\D/g, ''), expMonth: str(x.expMonth), expYear: str(x.expYear), cvv: str(x.cvv), notes: str(x.notes), favorite: x.favorite === true, categoryName, ...extrasOf(x) };
  });
  // Empty categories are kept too, so a restore recreates the full structure.
  for (const c of p.categories) if (c && typeof c.name === 'string' && c.name && !categories.includes(c.name)) categories.push(c.name);
  return { source: 'my-password', logins, categories, skipped: [], profiles, notes, cards };
}

registerJsonImporter((text) => {
  const e = parseExportJson(text);
  if (e.encrypted) throw new ImportFormatError('encrypted');
  return plainExportToImport(e);
});
