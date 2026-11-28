import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@my-password/ui';
import type { ReactNode } from 'react';
import { Landing } from './Landing';
import { Privacy } from './Privacy';

const wrap = (node: ReactNode) => render(<TooltipProvider>{node}</TooltipProvider>);

describe('Landing', () => {
  it('explains the app and signs in in one click', () => {
    const onLogin = vi.fn();
    wrap(<Landing googleLogin onLogin={onLogin} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/mật khẩu/i);
    // The label never changes with the server's configuration (nothing may move once it is known):
    // header first, then the hero and the closing call to action.
    const ctas = screen.getAllByRole('button', { name: 'Đăng nhập' });
    expect(ctas).toHaveLength(3);
    // Password accounts (mp add-user) still need Keycloak's own form: the header button skips the Google hint.
    fireEvent.click(ctas[0]!);
    expect(onLogin).toHaveBeenLastCalledWith(false);
    // The hero button goes straight to Google when the server has it (auth.login ignores the flag otherwise).
    fireEvent.click(ctas[1]!);
    expect(onLogin).toHaveBeenLastCalledWith(true);
    expect(screen.getAllByText('Miễn phí. Dùng tài khoản Google, không cần tạo tài khoản mới.').length).toBeGreaterThan(0);
    // The one thing strangers must know before they start.
    expect(screen.getByText(/Nếu quên master password/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /điều khoản/i }).getAttribute('href')).toBe('/privacy');
    const install = screen.getAllByRole('link', { name: /cài extension/i });
    expect(install.length).toBeGreaterThan(0);
    for (const link of install) expect(link.getAttribute('href')).toBe('https://github.com/ohmygodvt95/my-password/releases/latest');
  });

  it("does not promise free sign-up when the server has no Google login, and keeps the line's place", () => {
    const { container } = wrap(<Landing googleLogin={false} onLogin={() => {}} />);
    // Without Google there is no self-service sign-up: do not promise it.
    expect(screen.queryByText(/Miễn phí/)).toBeNull();
    expect(container.querySelectorAll('p.min-h-10').length).toBe(2);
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
    // Unknown configuration renders like "no Google": the reserved lines are there, empty.
    expect(screen.queryByText(/Miễn phí/)).toBeNull();
    expect(container.querySelectorAll('p.min-h-10').length).toBe(2);
  });
});

describe('Privacy', () => {
  it('states what the server keeps and what cannot be recovered, with a way back', () => {
    render(<Privacy />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/điều khoản/i);
    expect(screen.getByText(/chỉ lưu bản mã/i)).toBeTruthy();
    expect(screen.getByText(/không ai khôi phục được/i)).toBeTruthy();
    // Deleting the vault does not remove the sign-in account; say who to ask.
    expect(screen.getByText(/liên hệ chủ máy chủ/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /quay lại/i }).getAttribute('href')).toBe('/');
  });
});
