import { describe, expect, it } from 'vitest';
import { type ItemData, type LoginData, type VaultItem, allTags, duplicateItem, emptyLogin, fieldsOf, hasTag, healthIgnores, isArchived, normalizeTags, tagsOf, withExtras } from './items';

/** Exactly what the clients before tags/fields/archive wrote. */
const oldLogin = { kind: 'login', name: 'Old', urls: [{ url: 'https://old.example', match: 'domain' }], username: 'u', password: 'p', notes: '', categoryId: null, favorite: false, passwordUpdatedAt: null } as LoginData;
const oldNote = { kind: 'note', name: 'N', notes: 'body', categoryId: null, favorite: false } as ItemData;
const oldProfile = { kind: 'profile', name: 'P', categoryId: null, fullName: 'A', email: '', phone: '', company: '', address1: '', address2: '', city: '', state: '', postalCode: '', country: '' } as ItemData;

describe('items written before the optional extras existed', () => {
  it('read as no tags, no fields, not archived, nothing ignored', () => {
    for (const d of [oldLogin, oldNote, oldProfile]) {
      expect(tagsOf(d)).toEqual([]);
      expect(fieldsOf(d)).toEqual([]);
      expect(isArchived(d)).toBe(false);
      expect(healthIgnores(d)).toEqual([]);
    }
  });

  it('keep their exact shape when an edit leaves the extras empty', () => {
    const saved = withExtras(oldLogin, { tags: [], fields: [], archived: false, healthIgnore: [] });
    expect(saved).toEqual(oldLogin);
    expect(Object.keys(saved)).toEqual(Object.keys(oldLogin));
  });

  it('keep keys this client does not know', () => {
    const future = { ...oldLogin, passkey: { id: 'x' } } as LoginData;
    expect(withExtras(future, { tags: ['a'] })).toMatchObject({ passkey: { id: 'x' }, tags: ['a'] });
    expect(duplicateItem(future, (n) => `${n} copy`)).toMatchObject({ passkey: { id: 'x' } });
  });
});

describe('tolerant readers', () => {
  it('drop malformed values instead of throwing', () => {
    const bad = { ...oldLogin, tags: 'work', fields: [null, 3, { label: 'a' }, { label: 'ok', value: 'v', type: 'weird' }, { label: 'h', value: 's', type: 'hidden' }], archived: 'yes', healthIgnore: ['weak', 'nonsense', 4] } as unknown as ItemData;
    expect(tagsOf(bad)).toEqual([]);
    expect(fieldsOf(bad)).toEqual([{ label: 'ok', value: 'v', type: 'text' }, { label: 'h', value: 's', type: 'hidden' }]);
    expect(isArchived(bad)).toBe(false);
    expect(healthIgnores(bad)).toEqual(['weak']);
    expect(tagsOf({ ...oldLogin, tags: ['a', 5, ' a ', ''] } as unknown as ItemData)).toEqual(['a']);
  });
});

describe('normalizeTags', () => {
  it('trims, collapses spaces, removes case-insensitive repeats, caps length', () => {
    expect(normalizeTags(['  Công   việc ', 'công việc', '', 'x'.repeat(60)])).toEqual(['Công việc', 'x'.repeat(40)]);
  });
  it('caps the count', () => {
    expect(normalizeTags(Array.from({ length: 80 }, (_, i) => `t${i}`))).toHaveLength(30);
  });
});

describe('withExtras', () => {
  it('writes only what is set and removes what is cleared', () => {
    const a = withExtras(emptyLogin(), { tags: ['work'], fields: [{ label: ' PIN ', value: '12', type: 'hidden' }, { label: '', value: '', type: 'text' }], archived: true });
    expect(a).toMatchObject({ tags: ['work'], fields: [{ label: 'PIN', value: '12', type: 'hidden' }], archived: true });
    const b = withExtras(a, { tags: [], archived: false });
    expect('tags' in b).toBe(false);
    expect('archived' in b).toBe(false);
    expect(b.fields).toHaveLength(1);
  });
});

describe('allTags / hasTag', () => {
  const item = (id: string, data: ItemData, deletedAt: string | null = null): VaultItem => ({ id, revision: 1, deletedAt, data });
  it('lists tags of live items with counts, ignoring trash and counting archived as zero', () => {
    const items = [
      item('1', withExtras(oldLogin, { tags: ['Work', 'bank'] })),
      item('2', withExtras(oldNote, { tags: ['work'] })),
      item('3', withExtras(oldLogin, { tags: ['gone'] }), '2026-01-01'),
      item('4', withExtras(oldLogin, { tags: ['old'], archived: true })),
    ];
    expect(allTags(items)).toEqual([{ tag: 'bank', count: 1 }, { tag: 'old', count: 0 }, { tag: 'Work', count: 2 }]);
    expect(hasTag(items[1]!.data, 'WORK')).toBe(true);
    expect(hasTag(oldLogin, 'work')).toBe(false);
  });
});

describe('duplicateItem', () => {
  it('copies content, renames, and drops favourite, archive, history and ignores', () => {
    const src = withExtras({ ...oldLogin, favorite: true, totp: 'GEZDGNBVGY3TQOJQ', history: [{ password: 'x', changedAt: '2026-01-01' }] }, { tags: ['a'], archived: true, healthIgnore: ['weak'], fields: [{ label: 'l', value: 'v', type: 'text' }] });
    const copy = duplicateItem(src, (n) => `${n} (bản sao)`);
    expect(copy).toMatchObject({ name: 'Old (bản sao)', password: 'p', totp: 'GEZDGNBVGY3TQOJQ', favorite: false, tags: ['a'], fields: [{ label: 'l', value: 'v', type: 'text' }] });
    expect('archived' in copy || 'history' in copy || 'healthIgnore' in copy).toBe(false);
    expect(src.archived).toBe(true); // the source is untouched
  });
});
