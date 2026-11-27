import { type LoginData, type VaultItem, analyzeHealth } from '@my-password/core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HealthView } from './HealthView';
import { HealthNotices } from './ItemView';
import type { BreachState } from './useHealth';

const NOW = new Date('2026-11-28T00:00:00Z');
const login = (id: string, password: string, over: Partial<LoginData> = {}): VaultItem => ({
  id, revision: 1, deletedAt: null,
  data: { kind: 'login', name: id, urls: [{ url: `https://${id}.example`, match: 'domain' }], username: `${id}-user`, password, notes: '', categoryId: null, favorite: false, passwordUpdatedAt: '2026-06-01T00:00:00Z', ...over },
});
const score = (pw: string) => (pw.length >= 16 ? 4 : 1);
const items = [
  login('Weak', 'abc123'),
  login('Copy A', 'Same-Long-Password-1', { urls: [{ url: 'https://shop.example', match: 'domain' }], username: 'an' }),
  login('Copy B', 'Same-Long-Password-1', { urls: [{ url: 'https://shop.example', match: 'domain' }], username: 'an' }),
  login('Code host', 'Unique-Long-Password-9', { urls: [{ url: 'https://github.com', match: 'domain' }] }),
  login('Quiet', 'abc124', { healthIgnore: ['weak'] }),
];
const hits = new Map([['Weak', 4526]]);
const breach = (over: Partial<BreachState> = {}): BreachState => ({ enabled: true, hits, checkedAt: '2026-11-27T10:00:00Z', progress: null, failed: false, checkNow: vi.fn(), ...over });

function view(over: Partial<Parameters<typeof HealthView>[0]> = {}) {
  const report = analyzeHealth(items, score, NOW, { breached: hits });
  const props = { report, breach: breach(), ignoredCount: report.ignored, onRestoreIgnored: vi.fn(), onOpen: vi.fn(), onEdit: vi.fn(), onTrash: vi.fn(), onIgnore: vi.fn(), ...over };
  render(<HealthView {...props} />);
  return props;
}

describe('HealthView', () => {
  it('one card per warning group with its count; breached logins show how often', () => {
    view();
    expect(screen.getByTestId('health-count-Mật khẩu yếu').textContent).toBe('1');
    expect(screen.getByTestId('health-count-Mật khẩu dùng lại').textContent).toBe('0');
    expect(screen.getByTestId('health-count-Mục trùng lặp').textContent).toBe('1');
    expect(screen.getByTestId('health-count-Có thể bật xác thực hai bước').textContent).toBe('1');
    expect(screen.getByTestId('pwned-results').textContent).toContain('4.526 lần');
    expect(screen.getByTestId('breach-status').textContent).toMatch(/Tự động kiểm tra đang bật\. Kiểm tra lần cuối/);
  });

  it('each row opens its item and offers the one fix for its group', async () => {
    const user = userEvent.setup();
    const p = view();
    const results = within(screen.getByTestId('pwned-results'));
    await user.click(results.getByRole('button', { name: /^Weak/ }));
    expect(p.onOpen).toHaveBeenCalledExactlyOnceWith('Weak');
    await user.click(results.getByRole('button', { name: 'Đổi mật khẩu: Weak' }));
    expect(p.onEdit).toHaveBeenLastCalledWith('Weak');
    await user.click(screen.getByRole('button', { name: 'Thêm khóa 2FA: Code host' }));
    expect(p.onEdit).toHaveBeenLastCalledWith('Code host');
    // Of two identical items only the second is offered for removal.
    expect(screen.queryByRole('button', { name: 'Bỏ bản trùng: Copy A' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Bỏ bản trùng: Copy B' }));
    expect(p.onTrash).toHaveBeenCalledExactlyOnceWith('Copy B');
  });

  it('a warning can be ignored per item; ignored ones are counted and can be brought back', async () => {
    const user = userEvent.setup();
    const p = view();
    await user.click(within(screen.getByTestId('pwned-results')).getByRole('button', { name: 'Bỏ qua: Weak' }));
    expect(p.onIgnore).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'Weak' }), 'breached');
    expect(screen.getByText('1 cảnh báo đã bỏ qua')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hiện lại tất cả' }));
    expect(p.onRestoreIgnored).toHaveBeenCalledTimes(1);
  });

  it('says when the automatic check is off or has never run, and shows manual progress and failure', async () => {
    const user = userEvent.setup();
    const checkNow = vi.fn();
    view({ breach: breach({ enabled: false, checkedAt: null, hits: new Map(), checkNow }), report: analyzeHealth(items, score, NOW) });
    expect(screen.getByTestId('breach-status').textContent).toMatch(/đang tắt.*Chưa kiểm tra lần nào/);
    expect(screen.queryByTestId('pwned-results')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Kiểm tra rò rỉ' }));
    expect(checkNow).toHaveBeenCalledTimes(1);
    cleanup();

    view({ breach: breach({ progress: { done: 1, total: 3 }, failed: true }) });
    expect(screen.getByRole('button', { name: 'Đang kiểm tra 1/3…' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('alert').textContent).toMatch(/Không kiểm tra được/);
  });
});

describe('HealthNotices (on the item)', () => {
  it('lists the item’s warnings, the breach count included, each with its own Ignore', async () => {
    const user = userEvent.setup();
    const onIgnore = vi.fn();
    render(<HealthNotices checks={['breached', 'weak']} breachCount={4526} onIgnore={onIgnore} />);
    expect(screen.getByText(/đã xuất hiện 4\.526 lần/)).toBeTruthy();
    expect(screen.getByText('Mật khẩu này yếu, dễ bị đoán.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Bỏ qua: mật khẩu yếu' }));
    expect(onIgnore).toHaveBeenCalledExactlyOnceWith('weak');
  });
});
