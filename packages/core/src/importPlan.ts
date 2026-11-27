import { ApiError } from './api';
import type { ImportedCard, ImportedExtras, ImportedLogin, ImportedNote, ImportedProfile, ParsedImport } from './importers';
import { type CardData, type CategoryData, type LoginData, type NoteData, PROFILE_FIELDS, type ProfileData, type VaultItem, isCard, isCategory, isLogin, isNote, isProfile, withExtras } from './items';
import type { VaultStore } from './sync';

/** A duplicate login whose existing copy has no 2FA key, while the file has one. */
export type TotpAdd = { id: string; name: string; totp: string };
export type ImportPlan = { newCategories: string[]; logins: ImportedLogin[]; profiles: ImportedProfile[]; notes: ImportedNote[]; cards: ImportedCard[]; duplicates: number; totpAdds: TotpAdd[] };

/** Splits the optional extras off an imported row and applies them the way an edit would (no empty keys). */
const applyExtras = <D extends LoginData | NoteData | ProfileData | CardData>(data: D, x: ImportedExtras): D => withExtras(data, { tags: x.tags ?? [], fields: x.fields ?? [], archived: x.archived === true });

const profileKey = (p: { name: string } & Record<string, unknown>) => JSON.stringify([p.name, ...PROFILE_FIELDS.map((f) => p[f])]);

export function normalizeUrl(url: string): string {
  const raw = url.trim();
  try {
    const u = new URL(raw); // lowercases scheme and host only; paths are case-sensitive
    return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}${u.search}${u.hash}`;
  } catch {
    return raw.replace(/\/+$/, '');
  }
}

/** Same URL, username and password is a duplicate. Without a URL that is too
 * weak (reused email + password), so the name and notes must match as well. */
const dupKey = (url: string, username: string, password: string, name: string, notes: string) => {
  const u = normalizeUrl(url);
  return JSON.stringify(u ? [u, username, password] : ['', username, password, name.trim(), notes]);
};
const foldName = (s: string) => s.trim().toLocaleLowerCase('vi');

/** Decides what to create: skips exact duplicates (url, username, password) of live
 * logins or of earlier rows, and only the categories that are missing and used. */
export function planImport(existing: VaultItem[], parsed: ParsedImport): ImportPlan {
  // key → the vault item it duplicates (null for an earlier row of the same file)
  const seen = new Map<string, VaultItem | null>();
  for (const i of existing) {
    if (i.deletedAt || !isLogin(i.data)) continue;
    const d = i.data;
    const urls = d.urls.length ? d.urls.map((u) => u.url) : [''];
    for (const u of urls) seen.set(dupKey(u, d.username, d.password, d.name, d.notes), i);
  }
  const logins: ImportedLogin[] = [];
  const totpAdds: TotpAdd[] = [];
  let duplicates = 0;
  for (const l of parsed.logins) {
    const key = dupKey(l.url, l.username, l.password, l.name, l.notes);
    if (seen.has(key)) {
      duplicates++;
      const dup = seen.get(key);
      if (l.totp && dup && isLogin(dup.data) && !dup.data.totp && !totpAdds.some((a) => a.id === dup.id)) {
        totpAdds.push({ id: dup.id, name: dup.data.name, totp: l.totp });
      }
      continue;
    }
    seen.set(key, null);
    logins.push(l);
  }
  const seenProfiles = new Set(existing.filter((i) => !i.deletedAt && isProfile(i.data)).map((i) => profileKey(i.data as ProfileData)));
  const profiles: ImportedProfile[] = [];
  for (const p of parsed.profiles ?? []) {
    const k = profileKey(p);
    if (seenProfiles.has(k)) {
      duplicates++;
      continue;
    }
    seenProfiles.add(k);
    profiles.push(p);
  }
  const noteKey = (n: { name: string; notes: string }) => JSON.stringify([n.name.trim(), n.notes]);
  const seenNotes = new Set(existing.filter((i) => !i.deletedAt && isNote(i.data)).map((i) => noteKey(i.data as NoteData)));
  const notes: ImportedNote[] = [];
  for (const n of parsed.notes ?? []) {
    const k = noteKey(n);
    if (seenNotes.has(k)) {
      duplicates++;
      continue;
    }
    seenNotes.add(k);
    notes.push(n);
  }
  const cardKey = (c: { name: string; number: string; expMonth: string; expYear: string }) => JSON.stringify([c.name.trim(), c.number, c.expMonth, c.expYear]);
  const seenCards = new Set(existing.filter((i) => !i.deletedAt && isCard(i.data)).map((i) => cardKey(i.data as CardData)));
  const cards: ImportedCard[] = [];
  for (const c of parsed.cards ?? []) {
    const k = cardKey(c);
    if (seenCards.has(k)) {
      duplicates++;
      continue;
    }
    seenCards.add(k);
    cards.push(c);
  }
  const have = new Set(existing.filter((i) => !i.deletedAt && isCategory(i.data)).map((i) => foldName((i.data as CategoryData).name)));
  const used = new Set([...logins, ...profiles, ...notes, ...cards].map((l) => l.categoryName).filter((c): c is string => !!c).map(foldName));
  const wanted = parsed.source === 'my-password' ? parsed.categories : parsed.categories.filter((c) => used.has(foldName(c)));
  const newCategories: string[] = [];
  for (const c of wanted) {
    const f = foldName(c);
    if (!have.has(f)) {
      have.add(f);
      newCategories.push(c);
    }
  }
  return { newCategories, logins, profiles, notes, cards, duplicates, totpAdds };
}

/** Creates the planned categories and logins one by one; a failing item does not stop the rest. */
export async function runImport(
  store: VaultStore,
  plan: ImportPlan,
  onProgress?: (done: number, total: number) => void,
): Promise<{ imported: number; updated: number; failed: { name: string; error: string }[] }> {
  const total = importTotal(plan);
  let done = 0;
  const step = () => onProgress?.(++done, total);
  const failed: { name: string; error: string }[] = [];
  const errorCode = (e: unknown) => (e instanceof ApiError ? e.code : e instanceof Error ? e.message : String(e));

  for (const name of plan.newCategories) {
    try {
      await store.save(null, { kind: 'category', name } satisfies CategoryData);
    } catch (e) {
      failed.push({ name, error: errorCode(e) });
    }
    step();
  }
  const categoryIds = new Map<string, string>();
  for (const i of store.items()) if (!i.deletedAt && isCategory(i.data)) categoryIds.set(foldName(i.data.name), i.id);

  let imported = 0;
  for (const l of plan.logins) {
    const data: LoginData = {
      kind: 'login',
      name: l.name,
      urls: l.urls?.length ? l.urls : l.url ? [{ url: l.url, match: 'domain' }] : [],
      username: l.username,
      password: l.password,
      notes: l.notes,
      categoryId: (l.categoryName && categoryIds.get(foldName(l.categoryName))) || null,
      favorite: l.favorite,
      passwordUpdatedAt: l.passwordUpdatedAt ?? null,
      ...(l.totp ? { totp: l.totp } : {}),
      ...(l.history?.length ? { history: l.history } : {}),
    };
    try {
      await store.save(null, applyExtras(data, l));
      imported++;
    } catch (e) {
      failed.push({ name: l.name, error: errorCode(e) });
    }
    step();
  }
  for (const p of plan.profiles ?? []) {
    const { categoryName, tags: _tags, fields: _fields, archived: _archived, ...fields } = p;
    const data: ProfileData = { ...fields, kind: 'profile', categoryId: (categoryName && categoryIds.get(foldName(categoryName))) || null };
    try {
      await store.save(null, applyExtras(data, p));
      imported++;
    } catch (e) {
      failed.push({ name: p.name, error: errorCode(e) });
    }
    step();
  }
  for (const n of plan.notes ?? []) {
    const data: NoteData = { kind: 'note', name: n.name, notes: n.notes, favorite: n.favorite, categoryId: (n.categoryName && categoryIds.get(foldName(n.categoryName))) || null };
    try {
      await store.save(null, applyExtras(data, n));
      imported++;
    } catch (e) {
      failed.push({ name: n.name, error: errorCode(e) });
    }
    step();
  }
  for (const c of plan.cards ?? []) {
    const data: CardData = { kind: 'card', name: c.name, cardholder: c.cardholder, number: c.number, expMonth: c.expMonth, expYear: c.expYear, cvv: c.cvv, notes: c.notes, favorite: c.favorite, categoryId: (c.categoryName && categoryIds.get(foldName(c.categoryName))) || null };
    try {
      await store.save(null, applyExtras(data, c));
      imported++;
    } catch (e) {
      failed.push({ name: c.name, error: errorCode(e) });
    }
    step();
  }
  let updated = 0;
  for (const a of plan.totpAdds ?? []) {
    const cur = store.get(a.id);
    try {
      // Only fill a gap: skip if the item changed meanwhile and got a key or was deleted.
      if (cur && !cur.deletedAt && isLogin(cur.data) && !cur.data.totp) {
        await store.save(cur.id, { ...cur.data, totp: a.totp }, cur.revision);
        updated++;
      }
    } catch (e) {
      failed.push({ name: a.name, error: errorCode(e) });
    }
    step();
  }
  return { imported, updated, failed };
}

/** Number of writes runImport will make (for progress bars). */
export function importTotal(plan: ImportPlan): number {
  return plan.newCategories.length + plan.logins.length + (plan.profiles?.length ?? 0) + (plan.notes?.length ?? 0) + (plan.cards?.length ?? 0) + (plan.totpAdds?.length ?? 0);
}

/** Syncs first, then plans: the local cache may miss items written by another
 * device or by an earlier import whose responses were lost. */
export async function prepareImport(store: VaultStore, parsed: ParsedImport): Promise<ImportPlan> {
  await store.sync();
  return planImport(store.items(), parsed);
}
