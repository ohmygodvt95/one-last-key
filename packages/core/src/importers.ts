import { parseCsv } from './csv';
import { type CardData, type CustomField, FIELDS_MAX, PROFILE_FIELDS } from './items';

export type ImportedLogin = {
  name: string;
  url: string;
  username: string;
  password: string;
  notes: string;
  favorite: boolean;
  categoryName: string | null;
  /** Full URL list with match types (own exports only); otherwise `url` is used. */
  urls?: { url: string; match: 'domain' | 'host' }[];
  passwordUpdatedAt?: string | null;
  totp?: string;
  history?: { password: string; changedAt: string }[];
} & ImportedExtras;

/** Optional on every imported item; absent in formats that have no such thing. */
export type ImportedExtras = { tags?: string[]; fields?: CustomField[]; archived?: boolean };

export type ImportedNote = { name: string; notes: string; favorite: boolean; categoryName: string | null } & ImportedExtras;

export type ImportedProfile = Omit<import('./items').ProfileData, 'kind' | 'categoryId'> & { categoryName: string | null };

export type ImportedCard = Omit<CardData, 'kind' | 'categoryId'> & { categoryName: string | null };

export type ImportSource = 'lastpass' | 'chrome' | 'my-password' | 'bitwarden' | 'bitwarden-csv' | '1password' | 'keepass' | 'firefox' | 'google-authenticator';

export type ParsedImport = {
  source: ImportSource;
  logins: ImportedLogin[];
  categories: string[];
  skipped: { row: number; reason: 'secure_note' | 'empty' | 'unsupported' }[];
  /** Address profiles (own exports only). */
  profiles?: ImportedProfile[];
  /** Secure notes (LastPass, Bitwarden and own exports). */
  notes?: ImportedNote[];
  /** Payment cards (Bitwarden JSON and own exports). */
  cards?: ImportedCard[];
};

export type ImportFormatErrorCode = 'unknown_format' | 'missing_columns' | 'invalid_json' | 'unsupported_version' | 'encrypted' | 'encrypted_other' | 'too_large' | 'too_many_rows';

export class ImportFormatError extends Error {
  constructor(public code: ImportFormatErrorCode) {
    super(`import: ${code}`);
    this.name = 'ImportFormatError';
  }
}

/** Import files are untrusted: nothing larger than this is parsed (characters ≈ bytes for the formats supported). */
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
/** …and nothing with more entries than this. */
export const IMPORT_MAX_ROWS = 20_000;

/** Optional hook for JSON exports (registered by exporter.ts to avoid an import cycle). */
let jsonParser: ((text: string) => ParsedImport) | null = null;
export const registerJsonImporter = (f: (text: string) => ParsedImport) => {
  jsonParser = f;
};

function hostOf(url: string): string {
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`).hostname;
  } catch {
    return '';
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const truthy = (v: string) => /^(1|true|yes)$/i.test(v.trim());

function newImport(source: ImportSource): ParsedImport & { notes: ImportedNote[]; profiles: ImportedProfile[]; cards: ImportedCard[] } {
  return { source, logins: [], categories: [], skipped: [], notes: [], profiles: [], cards: [] };
}
const addCategory = (out: ParsedImport, c: string | null) => {
  if (c && !out.categories.includes(c)) out.categories.push(c);
};
/** "A/B\C" → "A / B / C". */
const folderName = (path: string, separator: RegExp): string | null => path.split(separator).map((p) => p.trim()).filter(Boolean).join(' / ') || null;
/** Milliseconds or seconds since the epoch → ISO, or undefined. */
function epochIso(v: string): string | undefined {
  const n = Number(v);
  if (!v.trim() || !Number.isFinite(n) || n <= 0) return undefined;
  const d = new Date(n < 1e11 ? n * 1000 : n);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
const isoDate = (v: unknown): string | undefined => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : undefined);

// --- Bitwarden (unencrypted JSON export) ------------------------------------

function bitwardenFields(v: unknown): CustomField[] {
  if (!Array.isArray(v)) return [];
  const out: CustomField[] = [];
  for (const f of v) {
    // 0 text, 1 hidden, 2 boolean; 3 ("linked") points at another field and has no value of its own.
    if (!isObj(f) || f.type === 3 || out.length >= FIELDS_MAX) continue;
    const label = str(f.name);
    const value = str(f.value);
    if (label || value) out.push({ label, value, type: f.type === 1 ? 'hidden' : 'text' });
  }
  return out;
}

function parseBitwardenJson(v: Record<string, unknown>): ParsedImport {
  if (v.encrypted === true || !Array.isArray(v.items)) throw new ImportFormatError(v.encrypted === true ? 'encrypted_other' : 'unknown_format');
  if (v.items.length > IMPORT_MAX_ROWS) throw new ImportFormatError('too_many_rows');
  const out = newImport('bitwarden');
  const folders = new Map<string, string>();
  for (const f of Array.isArray(v.folders) ? v.folders : []) {
    if (isObj(f) && typeof f.id === 'string') folders.set(f.id, folderName(str(f.name), /[\\/]/) ?? '');
  }
  v.items.forEach((item, idx) => {
    const row = idx + 1;
    if (!isObj(item)) return out.skipped.push({ row, reason: 'unsupported' });
    const name = str(item.name).trim();
    const notes = str(item.notes);
    const favorite = item.favorite === true;
    const categoryName = (typeof item.folderId === 'string' && folders.get(item.folderId)) || null;
    const fields = bitwardenFields(item.fields);
    const extras: ImportedExtras = { ...(fields.length ? { fields } : {}), ...(typeof item.archivedDate === 'string' && item.archivedDate ? { archived: true } : {}) };
    if (item.type === 1 && isObj(item.login)) {
      const l = item.login;
      // Bitwarden's match: 1 = host, 3 = exact; everything else (default, base domain, starts with, regex, never) → domain.
      const urls = (Array.isArray(l.uris) ? l.uris : []).filter(isObj).map((u) => ({ url: str(u.uri).trim(), match: u.match === 1 || u.match === 3 ? ('host' as const) : ('domain' as const) })).filter((u) => u.url);
      const history = (Array.isArray(item.passwordHistory) ? item.passwordHistory : []).filter(isObj).map((h) => ({ password: str(h.password), changedAt: isoDate(h.lastUsedDate) ?? '' })).filter((h) => h.password && h.changedAt);
      const totp = str(l.totp).trim();
      const username = str(l.username);
      const password = str(l.password);
      if (!urls.length && !username && !password && !notes && !fields.length) return out.skipped.push({ row, reason: 'empty' });
      addCategory(out, categoryName);
      const changed = isoDate(l.passwordRevisionDate);
      out.logins.push({ name: name || hostOf(urls[0]?.url ?? ''), url: urls[0]?.url ?? '', urls, username, password, notes, favorite, categoryName, ...(changed ? { passwordUpdatedAt: changed } : {}), ...(totp ? { totp } : {}), ...(history.length ? { history } : {}), ...extras });
    } else if (item.type === 2) {
      addCategory(out, categoryName);
      out.notes.push({ name: name || '(note)', notes, favorite, categoryName, ...extras });
    } else if (item.type === 3 && isObj(item.card)) {
      const c = item.card;
      const month = str(c.expMonth).trim();
      addCategory(out, categoryName);
      out.cards.push({ name: name || str(c.cardholderName), cardholder: str(c.cardholderName), number: str(c.number).replace(/\D/g, ''), expMonth: /^\d{1,2}$/.test(month) ? month.padStart(2, '0') : '', expYear: str(c.expYear).trim(), cvv: str(c.code), notes, favorite, categoryName, ...extras });
    } else if (item.type === 4 && isObj(item.identity)) {
      const d = item.identity;
      addCategory(out, categoryName);
      const profile = { name, categoryName, ...extras } as ImportedProfile;
      for (const f of PROFILE_FIELDS) profile[f] = str(d[f]);
      profile.fullName = [d.firstName, d.middleName, d.lastName].map(str).filter(Boolean).join(' ');
      if (notes) profile.fields = [...(profile.fields ?? []), { label: 'Notes', value: notes, type: 'text' }];
      out.profiles.push(profile);
    } else out.skipped.push({ row, reason: 'unsupported' });
  });
  return out;
}

// --- CSV formats -------------------------------------------------------------

type Csv = { header: string[]; rows: string[][]; get: (r: string[], name: string) => string; has: (...names: string[]) => boolean };

/** One "label: value" per line, as Bitwarden's CSV packs custom fields. */
function lineFields(text: string): CustomField[] {
  const out: CustomField[] = [];
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (!line.trim() || out.length >= FIELDS_MAX) continue;
    out.push(i < 0 ? { label: '', value: line.trim(), type: 'text' } : { label: line.slice(0, i).trim(), value: line.slice(i + 1).trim(), type: 'text' });
  }
  return out;
}

function parseBitwardenCsv(c: Csv): ParsedImport {
  const out = newImport('bitwarden-csv');
  c.rows.forEach((r, idx) => {
    const row = idx + 2;
    const name = c.get(r, 'name').trim();
    const notes = c.get(r, 'notes');
    const favorite = truthy(c.get(r, 'favorite'));
    const categoryName = folderName(c.get(r, 'folder'), /[\\/]/);
    const fields = lineFields(c.get(r, 'fields'));
    const extras: ImportedExtras = fields.length ? { fields } : {};
    if (c.get(r, 'type').trim().toLowerCase() === 'note') {
      addCategory(out, categoryName);
      return out.notes.push({ name: name || '(note)', notes, favorite, categoryName, ...extras });
    }
    const urls = c.get(r, 'login_uri').split(',').map((u) => u.trim()).filter(Boolean).map((url) => ({ url, match: 'domain' as const }));
    const username = c.get(r, 'login_username');
    const password = c.get(r, 'login_password');
    const totp = c.get(r, 'login_totp').trim();
    if (!urls.length && !username && !password && !notes && !name) return out.skipped.push({ row, reason: 'empty' });
    addCategory(out, categoryName);
    out.logins.push({ name: name || hostOf(urls[0]?.url ?? ''), url: urls[0]?.url ?? '', urls, username, password, notes, favorite, categoryName, ...(totp ? { totp } : {}), ...extras });
  });
  return out;
}

/** A row with a password or username is a login; one with only a title and notes is a secure note. */
function loginOrNote(out: ReturnType<typeof newImport>, row: number, e: { name: string; url: string; username: string; password: string; notes: string; favorite?: boolean; categoryName?: string | null; totp?: string; passwordUpdatedAt?: string } & ImportedExtras) {
  const { name, url, username, password, notes, favorite = false, categoryName = null, totp, passwordUpdatedAt, ...extras } = e;
  if (!url && !username && !password) {
    if (!notes.trim()) return out.skipped.push({ row, reason: 'empty' });
    addCategory(out, categoryName);
    return out.notes.push({ name: name || '(note)', notes, favorite, categoryName, ...extras });
  }
  addCategory(out, categoryName);
  out.logins.push({ name: name || hostOf(url), url, username, password, notes, favorite, categoryName, ...(passwordUpdatedAt ? { passwordUpdatedAt } : {}), ...(totp ? { totp } : {}), ...extras });
}

function parseOnePasswordCsv(c: Csv): ParsedImport {
  const out = newImport('1password');
  c.rows.forEach((r, idx) => {
    const tags = c.get(r, 'tags').split(/[;,]/).map((x) => x.trim()).filter(Boolean);
    loginOrNote(out, idx + 2, {
      name: c.get(r, 'title').trim(),
      url: (c.get(r, 'url') || c.get(r, 'website') || c.get(r, 'urls')).split(/[\n;]/)[0]!.trim(),
      username: c.get(r, 'username'),
      password: c.get(r, 'password'),
      notes: c.get(r, 'notes'),
      favorite: truthy(c.get(r, 'favorite')),
      totp: (c.get(r, 'otpauth') || c.get(r, 'one-time password')).trim() || undefined,
      ...(tags.length ? { tags } : {}),
      ...(truthy(c.get(r, 'archived')) ? { archived: true } : {}),
    });
  });
  return out;
}

/** KeePass 2.x ("Account","Login Name","Password","Web Site","Comments") and KeePassXC ("Group","Title",…,"TOTP"). */
function parseKeepassCsv(c: Csv): ParsedImport {
  const out = newImport('keepass');
  const xc = c.has('title');
  c.rows.forEach((r, idx) => {
    // KeePassXC writes the whole path; its first segment is the database's root group, not a category.
    const group = xc ? c.get(r, 'group').split('/').slice(1).join('/') : '';
    loginOrNote(out, idx + 2, {
      name: c.get(r, xc ? 'title' : 'account').trim(),
      url: c.get(r, xc ? 'url' : 'web site').trim(),
      username: c.get(r, xc ? 'username' : 'login name'),
      password: c.get(r, 'password'),
      notes: c.get(r, xc ? 'notes' : 'comments'),
      categoryName: folderName(group, /\//),
      totp: c.get(r, 'totp').trim() || undefined,
    });
  });
  return out;
}

function parseFirefoxCsv(c: Csv): ParsedImport {
  const out = newImport('firefox');
  c.rows.forEach((r, idx) => {
    const url = c.get(r, 'url').trim();
    // Firefox also exports its own sync credentials (chrome://FirefoxAccounts): not a website login.
    if (url && !/^https?:\/\//i.test(url)) return out.skipped.push({ row: idx + 2, reason: 'unsupported' });
    loginOrNote(out, idx + 2, { name: '', url, username: c.get(r, 'username'), password: c.get(r, 'password'), notes: '', passwordUpdatedAt: epochIso(c.get(r, 'timepasswordchanged')) });
  });
  return out;
}

function parseLastpassOrChrome(c: Csv): ParsedImport {
  const required = ['name', 'url', 'username', 'password'];
  if (!required.some((r) => c.has(r))) throw new ImportFormatError('unknown_format');
  if (!c.has(...required)) throw new ImportFormatError('missing_columns');
  const source: ImportSource = ['grouping', 'extra', 'fav'].some((h) => c.has(h)) ? 'lastpass' : 'chrome';
  const out = newImport(source);
  delete (out as ParsedImport).profiles;
  delete (out as ParsedImport).cards;
  c.rows.forEach((r, idx) => {
    const row = idx + 2; // 1-based, header is row 1
    const url = c.get(r, 'url').trim();
    const username = c.get(r, 'username');
    const password = c.get(r, 'password');
    const categoryName = source === 'lastpass' ? folderName(c.get(r, 'grouping'), /\\/) : null;
    if (source === 'lastpass' && url === 'http://sn') {
      addCategory(out, categoryName);
      out.notes.push({ name: c.get(r, 'name').trim() || '(note)', notes: c.get(r, 'extra'), favorite: c.get(r, 'fav').trim() === '1', categoryName });
      return;
    }
    if (!url && !username && !password) return out.skipped.push({ row, reason: 'empty' });
    addCategory(out, categoryName);
    const totp = source === 'lastpass' ? c.get(r, 'totp').trim() : '';
    out.logins.push({
      name: c.get(r, 'name').trim() || hostOf(url),
      url,
      username,
      password,
      notes: source === 'lastpass' ? c.get(r, 'extra') : c.get(r, 'note'),
      favorite: source === 'lastpass' && c.get(r, 'fav').trim() === '1',
      categoryName,
      ...(totp ? { totp } : {}),
    });
  });
  return out;
}

/**
 * Recognizes the file by its shape and parses it: this app's own export, Bitwarden (JSON, CSV),
 * 1Password, KeePass 2.x / KeePassXC, Firefox, LastPass or Chrome (CSV). The text is untrusted:
 * it is only ever read as data (JSON.parse and a CSV tokenizer), size and row count are capped,
 * and anything unrecognized is an ImportFormatError.
 */
export function detectAndParse(text: string): ParsedImport {
  if (text.length > IMPORT_MAX_BYTES) throw new ImportFormatError('too_large');
  const trimmed = text.replace(/^﻿/, '').trim();
  if (!trimmed) throw new ImportFormatError('unknown_format');
  if (trimmed.startsWith('{')) {
    let v: unknown;
    try {
      v = JSON.parse(trimmed);
    } catch {
      throw new ImportFormatError('invalid_json');
    }
    // Bitwarden files have no `format`; this app's own always do (and are handled by exporter.ts).
    if (isObj(v) && v.format === undefined && (Array.isArray(v.items) || v.encrypted === true)) return parseBitwardenJson(v);
    if (!jsonParser) throw new ImportFormatError('unknown_format');
    return jsonParser(trimmed);
  }
  const all = parseCsv(text);
  if (all.length - 1 > IMPORT_MAX_ROWS) throw new ImportFormatError('too_many_rows');
  const header = (all[0] ?? []).map((h) => h.trim().toLowerCase());
  if (header.length < 2) throw new ImportFormatError('unknown_format');
  const csv: Csv = {
    header,
    rows: all.slice(1),
    get: (r, name) => {
      const i = header.indexOf(name);
      return i >= 0 ? (r[i] ?? '') : '';
    },
    has: (...names) => names.every((n) => header.includes(n)),
  };
  if (csv.has('login_uri', 'login_password')) return parseBitwardenCsv(csv);
  if (csv.has('url', 'username', 'password') && (csv.has('formactionorigin') || csv.has('httprealm') || csv.has('timepasswordchanged'))) return parseFirefoxCsv(csv);
  if (csv.has('login name', 'password') && (csv.has('web site') || csv.has('account'))) return parseKeepassCsv(csv);
  if (csv.has('group', 'title', 'password')) return parseKeepassCsv(csv);
  if (csv.has('title', 'password') && (csv.has('url') || csv.has('website') || csv.has('urls'))) return parseOnePasswordCsv(csv);
  return parseLastpassOrChrome(csv);
}
