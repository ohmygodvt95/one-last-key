import { describe, expect, it } from 'vitest';
import type { ItemSummary, ListResult } from '../shared/messages';
import { buildView, cardLine, codeItems, defaultTab, entriesOf, fillableIds, fold, moveIndex, primaryAction } from './rows';

const item = (id: string, p: Partial<ItemSummary> = {}): ItemSummary => ({ id, kind: 'login', name: id, username: `${id}@mail`, url: `https://${id}.example`, categoryId: null, favorite: false, insecure: false, hasTotp: false, ...p });
const labels = { thisPage: 'Trang này', favorites: 'Yêu thích', recent: 'Gần đây', allItems: 'Tất cả', uncategorized: 'Chưa phân loại', otherResults: 'Kết quả khác' };

function data(p: Partial<ListResult> = {}): ListResult {
  const all = [item('alpha'), item('bank', { name: 'Ngân hàng', favorite: true, categoryId: 'c1' }), item('chat'), item('site')];
  return { pageUrl: 'https://site.example/login', current: [item('site')], all, categories: [], recent: ['chat', 'alpha'], ...p };
}

describe('primaryAction', () => {
  it('fills a login that matches the current page', () => {
    const d = data();
    expect(primaryAction(d.all[3]!, fillableIds(d))).toBe('fill');
  });
  it('copies the password of a login for another site', () => {
    const d = data();
    expect(primaryAction(d.all[0]!, fillableIds(d))).toBe('copyPassword');
  });
  it('never fills an https login into an http page from the popup', () => {
    const d = data({ current: [item('site', { insecure: true })] });
    expect(primaryAction(d.current[0]!, fillableIds(d))).toBe('copyPassword');
    expect(primaryAction(d.all[3]!, fillableIds(d))).toBe('copyPassword');
  });
  it('copies when there is no page at all', () => {
    const d = data({ pageUrl: null, current: [] });
    expect(primaryAction(d.all[3]!, fillableIds(d))).toBe('copyPassword');
  });
});

describe('defaultTab', () => {
  it('is the page when it has logins, otherwise everything', () => {
    expect(defaultTab(data())).toBe('page');
    expect(defaultTab(data({ current: [] }))).toBe('all');
    expect(defaultTab(null)).toBe('all');
  });
});

describe('buildView', () => {
  it('lists the logins of the page under its domain', () => {
    const v = buildView(data(), { tab: 'page', category: undefined, query: '' }, labels);
    expect(v.sections).toHaveLength(1);
    expect(v.sections[0]).toMatchObject({ title: 'Trang này · site.example', count: 1 });
    expect(entriesOf(v).map((e) => e.type === 'item' && e.item.id)).toEqual(['site']);
  });

  it('keeps the order of recently used logins', () => {
    const v = buildView(data(), { tab: 'recent', category: undefined, query: '' }, labels);
    expect(v.sections[0]!.items.map((i) => i.id)).toEqual(['chat', 'alpha']);
  });

  it('searches the whole vault without accents: this tab first, then the rest, never twice', () => {
    const d = data({ current: [item('site'), item('bank', { name: 'Ngân hàng' })] });
    const v = buildView(d, { tab: 'page', category: undefined, query: 'ngan  ' }, labels);
    expect(v.sections.map((s) => [s.id, s.items.map((i) => i.id)])).toEqual([['here', ['bank']]]);
    const w = buildView(d, { tab: 'page', category: undefined, query: 'a' }, labels);
    expect(w.sections.map((s) => [s.id, s.items.map((i) => i.id)])).toEqual([
      ['here', ['site', 'bank']],
      ['elsewhere', ['alpha', 'chat']],
    ]);
    expect(w.sections[1]!.title).toBe('Kết quả khác');
  });

  it('matches name, username and address', () => {
    const d = data();
    const ids = (q: string) => entriesOf(buildView(d, { tab: 'all', category: undefined, query: q }, labels)).map((e) => (e.type === 'item' ? e.item.id : ''));
    expect(ids('chat@mail')).toEqual(['chat']);
    expect(ids('alpha.example')).toEqual(['alpha']);
    expect(ids('zzz')).toEqual([]);
  });

  it('offers categories in "All" only when there is more than one group', () => {
    const cats = [{ id: 'c1', name: 'Công việc' }];
    const v = buildView(data({ categories: cats }), { tab: 'all', category: undefined, query: '' }, labels);
    expect(entriesOf(v).map((e) => (e.type === 'category' ? [e.group.name, e.group.count] : null))).toEqual([['Công việc', 1], ['Chưa phân loại', 3]]);
    const inside = buildView(data({ categories: cats }), { tab: 'all', category: 'c1', query: '' }, labels);
    expect(inside.back).toBe(true);
    expect(inside.sections[0]).toMatchObject({ title: 'Công việc' });
    expect(inside.sections[0]!.items.map((i) => i.id)).toEqual(['bank']);
    // Every login is in the one category: a list of one folder would only add a click.
    const flat = buildView(data({ categories: cats, all: [item('bank', { categoryId: 'c1' })] }), { tab: 'all', category: undefined, query: '' }, labels);
    expect(entriesOf(flat).every((e) => e.type === 'item')).toBe(true);
  });

  it('treats a login in a deleted category as uncategorized', () => {
    const d = data({ categories: [{ id: 'c1', name: 'Việc' }], all: [item('a', { categoryId: 'gone' }), item('b', { categoryId: 'c1' })] });
    const v = buildView(d, { tab: 'all', category: null, query: '' }, labels);
    expect(v.sections[0]!.items.map((i) => i.id)).toEqual(['a']);
  });
});

describe('fold', () => {
  it('drops Vietnamese accents and case', () => {
    expect(fold('Tài Khoản Đặc biệt')).toBe('tai khoan dac biet');
  });
});

describe('moveIndex', () => {
  it('moves and wraps with the arrow keys', () => {
    expect(moveIndex(0, 3, 'ArrowDown')).toBe(1);
    expect(moveIndex(2, 3, 'ArrowDown')).toBe(0);
    expect(moveIndex(0, 3, 'ArrowUp')).toBe(2);
    expect(moveIndex(1, 3, 'ArrowUp')).toBe(0);
  });
  it('pages without wrapping', () => {
    expect(moveIndex(1, 20, 'PageDown')).toBe(7);
    expect(moveIndex(18, 20, 'PageDown')).toBe(19);
    expect(moveIndex(3, 20, 'PageUp')).toBe(0);
  });
  it('stays put on an empty list and ignores other keys', () => {
    expect(moveIndex(0, 0, 'ArrowDown')).toBe(0);
    expect(moveIndex(1, 3, 'Enter')).toBe(1);
    expect(moveIndex(9, 3, 'ArrowDown')).toBe(0);
  });
});

describe('payment cards in the list', () => {
  const visa = item('visa', { kind: 'card', name: 'Thẻ Visa', username: '', url: '', card: { brand: 'Visa', last4: '1111', cardholder: 'NGUYEN VAN AN', expiry: '03/31', hasCvv: true } });
  const withCard = () => data({ all: [...data().all, visa], recent: ['visa', 'chat'] });

  it('a card row copies its number, even if its id were among the fillable ones', () => {
    expect(primaryAction(visa, new Set())).toBe('copyCardNumber');
    expect(primaryAction(visa, new Set(['visa']))).toBe('copyCardNumber');
    expect(primaryAction(item('site'), new Set(['site']))).toBe('fill');
  });

  it('cards sit in "All" and "Recent" with the logins, never under "This page"', () => {
    const d = withCard();
    expect(buildView(d, { tab: 'all', category: undefined, query: '' }, labels).sections[0]!.items.map((i) => i.id)).toContain('visa');
    expect(buildView(d, { tab: 'recent', category: undefined, query: '' }, labels).sections[0]!.items.map((i) => i.id)).toEqual(['visa', 'chat']);
    expect(buildView(d, { tab: 'page', category: undefined, query: '' }, labels).sections[0]!.items.map((i) => i.id)).toEqual(['site']);
  });

  it('search finds a card by name, brand, holder and last four digits', () => {
    const found = (query: string) => buildView(withCard(), { tab: 'all', category: undefined, query }, labels).sections.flatMap((s) => s.items.map((i) => i.id));
    for (const q of ['the visa', 'VISA', 'nguyen van', '1111']) expect(found(q)).toEqual(['visa']);
    expect(found('4111')).toEqual([]);
  });

  it('the second line shows brand and last four digits, or the holder without a number', () => {
    expect(cardLine(visa.card!)).toBe('Visa •••• 1111');
    expect(cardLine({ ...visa.card!, brand: '' })).toBe('•••• 1111');
    expect(cardLine({ ...visa.card!, brand: '', last4: '' })).toBe('NGUYEN VAN AN');
  });
});

describe('codeItems', () => {
  const all = [item('zeta', { hasTotp: true }), item('alpha', { hasTotp: true, username: 'me@work' }), item('fav', { hasTotp: true, favorite: true }), item('plain'), item('card', { kind: 'card', hasTotp: true })];
  const data = { all } as Pick<ListResult, 'all'>;

  it('lists the logins with a 2FA key, favourites first then by name', () => {
    expect(codeItems(data, '').map((i) => i.id)).toEqual(['fav', 'alpha', 'zeta']);
  });

  it('follows the search box', () => {
    expect(codeItems(data, 'ME@WORK').map((i) => i.id)).toEqual(['alpha']);
    expect(codeItems(data, 'zeta.example').map((i) => i.id)).toEqual(['zeta']);
  });
});
