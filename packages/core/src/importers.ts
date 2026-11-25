import { parseCsv } from './csv';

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
};

export type ImportedProfile = Omit<import('./items').ProfileData, 'kind' | 'categoryId'> & { categoryName: string | null };

export type ImportSource = 'lastpass' | 'chrome' | 'my-password';

export type ParsedImport = {
  source: ImportSource;
  logins: ImportedLogin[];
  categories: string[];
  skipped: { row: number; reason: 'secure_note' | 'empty' }[];
  /** Address profiles (own exports only). */
  profiles?: ImportedProfile[];
};

export type ImportFormatErrorCode = 'unknown_format' | 'missing_columns' | 'invalid_json' | 'unsupported_version' | 'encrypted';

export class ImportFormatError extends Error {
  constructor(public code: ImportFormatErrorCode) {
    super(`import: ${code}`);
    this.name = 'ImportFormatError';
  }
}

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

export function detectAndParse(text: string): ParsedImport {
  const trimmed = text.trim();
  if (!trimmed) throw new ImportFormatError('unknown_format');
  if (trimmed.startsWith('{')) {
    if (!jsonParser) throw new ImportFormatError('unknown_format');
    return jsonParser(trimmed);
  }
  const rows = parseCsv(text);
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  if (header.length < 2) throw new ImportFormatError('unknown_format');
  const col = (name: string) => header.indexOf(name);
  const required = ['name', 'url', 'username', 'password'];
  if (!required.some((r) => col(r) >= 0)) throw new ImportFormatError('unknown_format');
  if (!required.every((r) => col(r) >= 0)) throw new ImportFormatError('missing_columns');

  const source: ImportSource = ['grouping', 'extra', 'fav'].some((h) => col(h) >= 0) ? 'lastpass' : 'chrome';
  const get = (r: string[], name: string) => {
    const i = col(name);
    return i >= 0 ? (r[i] ?? '') : '';
  };

  const out: ParsedImport = { source, logins: [], categories: [], skipped: [] };
  rows.slice(1).forEach((r, idx) => {
    const row = idx + 2; // 1-based, header is row 1
    const url = get(r, 'url').trim();
    const username = get(r, 'username');
    const password = get(r, 'password');
    if (source === 'lastpass' && url === 'http://sn') return out.skipped.push({ row, reason: 'secure_note' });
    if (!url && !username && !password) return out.skipped.push({ row, reason: 'empty' });
    const grouping = source === 'lastpass' ? get(r, 'grouping').trim() : '';
    const categoryName = grouping ? grouping.split('\\').map((p) => p.trim()).filter(Boolean).join(' / ') : null;
    if (categoryName && !out.categories.includes(categoryName)) out.categories.push(categoryName);
    out.logins.push({
      name: get(r, 'name').trim() || hostOf(url),
      url,
      username,
      password,
      notes: source === 'lastpass' ? get(r, 'extra') : get(r, 'note'),
      favorite: source === 'lastpass' && get(r, 'fav').trim() === '1',
      categoryName,
    });
  });
  return out;
}
