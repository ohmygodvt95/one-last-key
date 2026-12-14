import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@my-password/ui';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { setRenderLang } from '../i18n';
import { EXTENSION_URL, SOURCE_URL, VIDEO_EMBED, VIDEO_URL } from '../links';
import { Landing } from './Landing';
import { Privacy } from './Privacy';
import { landingEn, landingVi } from './landingContent';
import shotSizes from './shots/shots.json';

const wrap = (node: ReactNode) => render(<TooltipProvider>{node}</TooltipProvider>);
/** The page as it is written into index.html, in one language. */
const staticHtml = (lang: 'vi' | 'en') => {
  setRenderLang(lang);
  return renderToStaticMarkup(
    <TooltipProvider>
      <Landing />
    </TooltipProvider>,
  );
};
afterEach(() => setRenderLang('vi'));

describe('Landing', () => {
  it('says what it is, signs in in one click, and is free', () => {
    const onLogin = vi.fn();
    wrap(<Landing googleLogin onLogin={onLogin} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Chiếc chìa khóa cuối cùng bạn cần.');
    expect(screen.getByRole('heading', { level: 2, name: 'Nhớ một. Quên phần còn lại.' })).toBeTruthy();
    // The labels never change with the server's configuration (nothing may move once it is known).
    // Password accounts still need Keycloak's own form: the header button skips the Google hint.
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(onLogin).toHaveBeenLastCalledWith(false);
    // The hero and the closing call to action go straight to Google when the server has it (auth.login ignores the flag otherwise).
    const ctas = screen.getAllByRole('button', { name: 'Nhận chìa khóa của bạn' });
    expect(ctas).toHaveLength(2);
    fireEvent.click(ctas[0]!);
    expect(onLogin).toHaveBeenLastCalledWith(true);
    // "Free" is said next to both, and has a section of its own.
    expect(screen.getAllByText('Miễn phí. Không cần thẻ thanh toán.')).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 2, name: 'Miễn phí, đủ mọi tính năng.' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Đăng nhập bằng Google' })).toBeTruthy();
    // "See how it works" goes to the section of that name.
    expect(screen.getByRole('link', { name: 'Xem cách hoạt động' }).getAttribute('href')).toBe('#how');
    expect(document.querySelector('#how h2')?.textContent).toBe('Cách hoạt động');
    // The one thing strangers must know before they start, in the app's own words for it.
    expect(screen.getByText(/Nếu quên master password, không ai lấy lại được/)).toBeTruthy();
    expect(screen.getAllByText(/khóa khôi phục/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/mã khôi phục/)).toBeNull();
    expect(screen.getByRole('link', { name: /điều khoản/i }).getAttribute('href')).toBe('/privacy');
    // The contact form runs HubSpot's script, so it lives on a page of its own, opened in its own tab.
    const contact = screen.getByRole('link', { name: 'Liên hệ' });
    expect(contact.getAttribute('href')).toBe('/contact');
    expect(contact.getAttribute('target')).toBe('_blank');
    expect(contact.getAttribute('rel')).toBe('noopener noreferrer');
    // The extension comes from the Chrome Web Store, in its own tab; no zip to unpack, so no steps for it.
    const ext = screen.getByRole('link', { name: 'Cài từ Chrome Web Store' });
    expect(ext.getAttribute('href')).toBe('https://chromewebstore.google.com/detail/one-last-key/mempjfbmfkmmclhkkimildfjnliingbn');
    expect(ext.getAttribute('target')).toBe('_blank');
    expect(ext.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.queryByText(/chrome:\/\/extensions|Load unpacked/)).toBeNull();
    // "Available in the Chrome Web Store" in the header and under the hero, with the store's logo.
    const badges = screen.getAllByRole('link', { name: 'Có trên Chrome Web Store' });
    expect(badges).toHaveLength(2);
    for (const b of badges) {
      expect(b.getAttribute('href')).toBe(EXTENSION_URL);
      expect(b.querySelector('img')!.getAttribute('src')).toBe('/chrome-web-store.svg');
    }
    expect(document.querySelector('header')!.contains(badges[0]!)).toBe(true);
    // The source code on GitHub: in the header, in the security section and in the footer, each in its own tab.
    const source = [...document.querySelectorAll<HTMLAnchorElement>(`a[href="${SOURCE_URL}"]`)];
    expect(source).toHaveLength(3);
    for (const a of source) {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    }
    expect(screen.getAllByRole('link', { name: 'Xem mã nguồn trên GitHub' })).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 3, name: 'Mã nguồn công khai trên GitHub' })).toBeTruthy();
    expect(screen.getByText(/FSL-1\.1/)).toBeTruthy();
  });

  it('plays the video in place, and loads nothing of YouTube until then', () => {
    wrap(<Landing onLogin={() => {}} />);
    expect(screen.getByRole('link', { name: 'Video' }).getAttribute('href')).toBe('#video');
    expect(document.querySelector('#video h2')?.textContent).toBe('Xem One Last Key trong 30 giây');
    expect(document.querySelector('iframe')).toBeNull();
    const play = screen.getByRole('link', { name: 'Phát video giới thiệu One Last Key' });
    // Before the app has loaded, the same link opens the video on YouTube.
    expect(play.getAttribute('href')).toBe(VIDEO_URL);
    expect(play.querySelector('img')!.getAttribute('src')).toBe('/video-poster.webp');
    fireEvent.click(play);
    const frame = document.querySelector('iframe')!;
    expect(frame.getAttribute('src')).toBe(VIDEO_EMBED);
    expect(frame.getAttribute('src')).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\//);
    // The page sends no referrer; YouTube's player needs one.
    expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(screen.queryByRole('link', { name: 'Phát video giới thiệu One Last Key' })).toBeNull();
  });

  it('does not promise Google sign-in on a server without it, and nothing changes size', () => {
    const { container } = wrap(<Landing googleLogin={false} onLogin={() => {}} />);
    expect(screen.queryByText(/Google(?! Authenticator)/)).toBeNull(); // importing from Google Authenticator is not Google sign-in
    expect(screen.getByRole('heading', { level: 3, name: 'Đăng nhập là dùng' })).toBeTruthy();
    // Still free, and the swapped point sits in a box whose height is reserved.
    expect(screen.getAllByText('Miễn phí. Không cần thẻ thanh toán.')).toHaveLength(2);
    expect(container.querySelectorAll('#free li.min-h-44')).toHaveLength(3);
  });

  it('works before the app has loaded: every sign-in button is a form that GETs /signin', () => {
    // No onLogin: this is the page as it is written into index.html.
    const { container } = wrap(<Landing />);
    const forms = [...container.querySelectorAll('form')];
    expect(forms).toHaveLength(3);
    for (const f of forms) {
      expect(f.getAttribute('action')).toBe('/signin');
      expect(f.getAttribute('method')).toBe('get');
      expect(f.querySelector('button[type=submit]')).toBeTruthy();
    }
    // Only the header button asks for Keycloak's own form.
    expect(forms.map((f) => f.querySelector<HTMLInputElement>('input[name=form]')?.value ?? null)).toEqual(['1', null, null]);
    // Unknown configuration reads like the published service: free, with Google.
    expect(screen.getAllByText('Miễn phí. Không cần thẻ thanh toán.')).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 3, name: 'Đăng nhập bằng Google' })).toBeTruthy();
  });

  it.each(['vi', 'en'] as const)('the ready-made HTML (%s) claims nothing the product does not do', (lang) => {
    const html = staticHtml(lang);
    // Source-available, not "open source" (the license forbids competing services); no self-hosting
    // instructions; no link outside this site but the store, the video and the source code.
    expect(html).not.toMatch(/open.?source|mã nguồn mở|self.?host|tự host|docker|curl /i);
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);
    expect(hrefs.length).toBeGreaterThan(5);
    for (const href of hrefs.filter((h) => h !== EXTENSION_URL && h !== VIDEO_URL && h !== SOURCE_URL)) expect(href).toMatch(/^(#|\/)/);
    expect(hrefs).toContain(SOURCE_URL);
    expect(hrefs).toContain(EXTENSION_URL);
    expect(hrefs).toContain(VIDEO_URL);
    expect(html).not.toContain('<iframe');
    // No sharing between people, no mobile app, no autofill outside the browser, no unlimited storage.
    expect(html).not.toMatch(/for teams|your team|share access|cho nhóm|chia sẻ quyền/i);
    expect(html).not.toMatch(/site and app|every device|mọi thiết bị bạn dùng|unlimited|không giới hạn|forever|mãi mãi|trọn đời/i);
    // Only brands that are import formats or supported browsers; none of the old illustration's.
    expect(html).not.toMatch(/gmail|vietcombank|shopee|facebook|zalo/i);
  });

  it('both languages have the same shape, and name only importers that exist', () => {
    const shape = (v: unknown): unknown => (Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v);
    expect(shape(landingEn)).toEqual(shape(landingVi));
    for (const L of [landingVi, landingEn]) {
      expect(L.benefits).toHaveLength(4);
      expect(L.how).toHaveLength(3);
      expect(L.faq).toHaveLength(4);
      for (const name of ['Chrome', 'Firefox', 'Bitwarden', '1Password', 'KeePass', 'LastPass']) expect(L.how[1]!.body).toContain(name);
    }
  });

  it('every screenshot has its size, a description, both colour schemes, and only the first loads eagerly', () => {
    const { container } = wrap(<Landing />);
    const imgs = [...container.querySelectorAll<HTMLImageElement>('picture > img')];
    // vault, popup (beside the hero), autofill, health, generator, authenticator, codes, popup: light and dark each.
    expect(imgs).toHaveLength(16);
    for (const img of imgs) {
      const name = /\/shots\/([a-z]+)-(light|dark)@1x\.webp/.exec(img.getAttribute('src')!)![1] as keyof typeof shotSizes;
      expect(Number(img.getAttribute('width'))).toBe(shotSizes[name].width);
      expect(Number(img.getAttribute('height'))).toBe(shotSizes[name].height);
      expect(img.getAttribute('srcset')).toMatch(new RegExp(`@1x\\.webp ${shotSizes[name].width}w, .*@2x\\.webp ${shotSizes[name].width * 2}w`));
      expect(img.getAttribute('sizes')).toBeTruthy();
      expect(img.parentElement!.className).toMatch(/^olk-shot-(light|dark)$/);
      expect(img.parentElement!.querySelector('source[type="image/avif"]')!.getAttribute('srcset')).toContain('@2x.avif');
      expect(img.getAttribute('loading')).toBe(name === 'vault' ? 'eager' : 'lazy');
      // Described, unless it is decoration (the popup floating beside the hero).
      if (!img.closest('[aria-hidden="true"]')) expect(img.getAttribute('alt')!.length).toBeGreaterThan(40);
    }
    expect(container.querySelectorAll('picture.olk-shot-light')).toHaveLength(8);
    expect(container.querySelectorAll('picture.olk-shot-dark')).toHaveLength(8);
    // The descriptions follow the language.
    expect(staticHtml('en')).toContain('alt="The One Last Key vault:');
  });
});

describe('Privacy', () => {
  it('states what the server keeps and what cannot be recovered, with a way back', () => {
    render(<Privacy />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/điều khoản/i);
    expect(screen.getByText(/chỉ lưu bản mã/i)).toBeTruthy();
    expect(screen.getByText(/không ai khôi phục được/i)).toBeTruthy();
    // Deleting the vault does not remove the sign-in account; say who to ask.
    expect(screen.getByText(/hãy liên hệ chúng tôi/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /quay lại/i }).getAttribute('href')).toBe('/');
    const contact = screen.getByRole('link', { name: 'Liên hệ' });
    expect(contact.getAttribute('href')).toBe('/contact');
    expect(contact.getAttribute('rel')).toBe('noopener noreferrer');
  });
});

describe('Privacy, with analytics', () => {
  it('says that Google Tag Manager and Analytics run, only when the server loads them', () => {
    const { rerender } = render(<Privacy />);
    expect(screen.queryByRole('heading', { name: 'Thống kê truy cập' })).toBeNull();
    rerender(<Privacy analytics />);
    expect(screen.getByRole('heading', { name: 'Thống kê truy cập' })).toBeTruthy();
    expect(screen.getByText(/Google Tag Manager và Google Analytics/)).toBeTruthy();
  });
});
