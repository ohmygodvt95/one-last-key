import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { dicts } from '../i18n';
import { GUIDE_SECTIONS } from '../vault/route';
import { SHORTCUTS, shortcutKeys } from '../vault/shortcuts';
import { type GuideActions, GuideView, matchingTopics, plainGuideText } from './GuideView';
import { tourLabels, tourSteps } from './tour';

const t = dicts.vi;

function setup(section: (typeof GUIDE_SECTIONS)[number] | null = null) {
  const actions: GuideActions = { go: vi.fn(), startTour: vi.fn(), quickFind: vi.fn(), generator: vi.fn(), sync: vi.fn() };
  const onSection = vi.fn();
  const view = render(
    <main>
      <GuideView section={section} onSection={onSection} onBack={() => {}} actions={actions} />
    </main>,
  );
  return { actions, onSection, user: userEvent.setup(), ...view };
}

const allText = (o: unknown): string[] => (typeof o === 'string' ? [o] : Array.isArray(o) ? o.flatMap(allText) : o && typeof o === 'object' ? Object.values(o).flatMap(allText) : []);

describe('guide content', () => {
  it('has every section in both languages, with the same shape', () => {
    for (const id of GUIDE_SECTIONS) {
      const vi = dicts.vi.guide.sections[id];
      const en = dicts.en.guide.sections[id];
      expect(vi.title && vi.lead && en.title && en.lead, id).toBeTruthy();
      expect(en.topics.length, id).toBe(vi.topics.length);
      vi.topics.forEach((topic, i) => {
        expect(topic.steps.length, `${id} / ${topic.title}`).toBeGreaterThan(0);
        expect(en.topics[i]!.steps.length, `${id} / ${topic.title}`).toBe(topic.steps.length);
        expect(!!en.topics[i]!.note, `${id} / ${topic.title}`).toBe(!!topic.note);
      });
    }
    expect(Object.keys(dicts.en.guide.sections)).toEqual(Object.keys(dicts.vi.guide.sections));
    expect(Object.keys(dicts.vi.guide.sections).sort()).toEqual([...GUIDE_SECTIONS].sort());
  });

  it('names only real shortcuts, so key caps come from the same table as the "?" dialog', () => {
    const actions = new Set(SHORTCUTS.map((s) => s.action));
    for (const lang of ['vi', 'en'] as const) {
      const texts = [...allText(dicts[lang].guide.sections), ...allText(dicts[lang].tour.steps)];
      const tokens = texts.flatMap((x) => [...x.matchAll(/\{k:(\w+)\}/g)].map((m) => m[1]!));
      expect(tokens.length).toBeGreaterThan(5);
      for (const name of tokens) expect(actions.has(name as never), `${lang}: {k:${name}}`).toBe(true);
      // No stray braces left by a mistyped token.
      for (const x of texts) expect(x.replace(/\{k:\w+\}/g, ''), x).not.toMatch(/[{}]/);
    }
    expect(plainGuideText('Nhấn {k:new} để thêm')).toBe('Nhấn N để thêm');
    expect(plainGuideText('{k:quickFind}')).toBe(shortcutKeys('quickFind').join('+'));
  });

  it('filters topics without caring about accents or case', () => {
    const health = t.guide.sections.health;
    expect(matchingTopics(health, '')).toBe(health.topics);
    expect(matchingTopics(health, 'KIEM TRA MAT KHAU')).toBe(health.topics); // the section title matches: all of it
    expect(matchingTopics(t.guide.sections.start, 'khoa khoi phuc moi').map((x) => x.title)).toEqual(['Đổi master password hoặc khóa khôi phục']);
    expect(matchingTopics(health, 'zzz')).toEqual([]);
  });
});

describe('GuideView', () => {
  it('shows every section with its steps, and the shortcut table from SHORTCUTS', () => {
    setup();
    expect(screen.getByRole('heading', { level: 1, name: 'Hướng dẫn sử dụng' })).toBeTruthy();
    for (const id of GUIDE_SECTIONS) expect(screen.getByRole('heading', { level: 2, name: t.guide.sections[id].title })).toBeTruthy();
    const shortcuts = screen.getByRole('region', { name: t.guide.sections.shortcuts.title });
    for (const s of SHORTCUTS) expect(within(shortcuts).getAllByText(s.label(t)).length).toBeGreaterThan(0);
    expect(within(shortcuts).getAllByText('Shift').length).toBeGreaterThan(0);
  });

  it('lists the sections as links to their own address and reports the one picked', async () => {
    const { user, onSection } = setup();
    const nav = screen.getByRole('navigation', { name: 'Chủ đề' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(GUIDE_SECTIONS.map((s) => `/guide/${s}`));
    await user.click(within(nav).getByRole('link', { name: t.guide.sections['import-export'].title }));
    expect(onSection).toHaveBeenCalledWith('import-export');
    expect(within(nav).getByRole('link', { name: t.guide.sections['import-export'].title }).getAttribute('aria-current')).toBe('true');
    // The picker for narrow screens does the same.
    await user.selectOptions(screen.getByRole('combobox', { name: 'Chủ đề' }), 'sync');
    expect(onSection).toHaveBeenLastCalledWith('sync');
  });

  it('starts on the section named in the address', () => {
    setup('extension');
    const nav = screen.getByRole('navigation', { name: 'Chủ đề' });
    expect(within(nav).getByRole('link', { name: t.guide.sections.extension.title }).getAttribute('aria-current')).toBe('true');
  });

  it('filters the guide, says how much matched, and offers the way back when nothing does', async () => {
    const { user } = setup();
    const box = screen.getByRole('searchbox', { name: 'Tìm trong hướng dẫn…' });
    await user.type(box, 'ma qr');
    expect(screen.getByRole('heading', { level: 2, name: t.guide.sections['2fa'].title })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: t.guide.sections.sync.title })).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/mục hướng dẫn khớp/);
    expect(document.querySelectorAll('mark').length).toBeGreaterThan(0);

    await user.clear(box);
    await user.type(box, 'khongcogi');
    expect(screen.getByText('Không có hướng dẫn nào khớp “khongcogi”.')).toBeTruthy();
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Xem toàn bộ hướng dẫn' }));
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(GUIDE_SECTIONS.length);
  });

  it('takes the reader straight to a feature and starts the tour', async () => {
    const { user, actions } = setup();
    await user.click(screen.getByRole('button', { name: 'Mở Kiểm tra mật khẩu' }));
    expect(actions.go).toHaveBeenCalledWith({ view: 'health' });
    await user.click(screen.getByRole('button', { name: 'Mở Nhập dữ liệu' }));
    expect(actions.go).toHaveBeenCalledWith({ view: 'settings', section: 'import' });
    await user.click(screen.getByRole('button', { name: 'Mở Tìm nhanh' }));
    expect(actions.quickFind).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Bắt đầu vòng giới thiệu' }));
    expect(actions.startTour).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'Cài extension' }).getAttribute('rel')).toContain('noopener');
  });
});

describe('tour steps', () => {
  it('has words for every step in both languages and marks its targets', () => {
    for (const lang of ['vi', 'en', 'ja', 'ko', 'es', 'zh'] as const) {
      const steps = tourSteps(dicts[lang]);
      expect(steps.map((s) => s.id)).toEqual(['welcome', 'nav', 'add', 'search', 'list', 'health', 'authenticator', 'account', 'guide']);
      for (const s of steps) expect(s.title.trim().length, s.id).toBeGreaterThan(1); // Chinese and Japanese titles are short
      expect(steps[0]!.target).toBeUndefined(); // the welcome is centred
      for (const s of steps.slice(1)) for (const sel of [s.target!].flat()) expect(sel).toMatch(/^\[data-tour="[\w-]+"\]$/);
      expect(tourLabels(dicts[lang]).step(2, 8)).toMatch(/2.*8|8.*2/); // some languages put the total first
    }
  });
});
