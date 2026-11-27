import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Landing } from './Landing';
import { Privacy } from './Privacy';

describe('Landing', () => {
  it('explains the app and signs in with Google in one click', () => {
    const onLogin = vi.fn();
    render(<Landing googleLogin onLogin={onLogin} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/mật khẩu/i);
    const ctas = screen.getAllByRole('button', { name: 'Đăng nhập bằng Google' });
    expect(ctas.length).toBeGreaterThan(0);
    fireEvent.click(ctas[0]!);
    expect(onLogin).toHaveBeenLastCalledWith(true);
    // Password accounts (mp add-user) still need Keycloak's own form: the header button skips the Google hint.
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(onLogin).toHaveBeenLastCalledWith(false);
    expect(screen.getAllByText('Miễn phí. Không cần tạo tài khoản mới.').length).toBeGreaterThan(0);
    // The one thing strangers must know before they start.
    expect(screen.getByText(/quên master password/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /điều khoản/i }).getAttribute('href')).toBe('/privacy');
    expect(screen.getByRole('link', { name: /extension/i }).getAttribute('href')).toBe('https://github.com/ohmygodvt95/my-password/releases/latest');
  });

  it('uses a plain sign-in label when the server has no Google login', () => {
    render(<Landing googleLogin={false} onLogin={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Đăng nhập bằng Google' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Đăng nhập' }).length).toBeGreaterThan(0);
    // Without Google there is no self-service sign-up: do not promise it.
    expect(screen.queryByText('Miễn phí. Không cần tạo tài khoản mới.')).toBeNull();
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
