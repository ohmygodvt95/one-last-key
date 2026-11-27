import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { emptyLogin, emptyNote, emptyProfile } from '@my-password/core';
import type { VaultStore } from '@my-password/core';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/ui';
import { ItemForm } from './ItemForm';
import { CopyField, ItemView, PasswordField, TotpField } from './ItemView';
import type { ListItem } from './kinds';

const setClipboard = (writeText: (s: string) => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText, readText: async () => '' } });
const ui = (el: ReactElement) => render(<ToastProvider>{el}</ToastProvider>);
const noop = () => {};
const item = (data: ListItem['data'], deletedAt: string | null = null): ListItem => ({ id: 'a1', revision: 3, deletedAt, data });

afterEach(() => vi.useRealTimers());

describe('CopyField', () => {
  it('says "copied" only when the clipboard write worked, and reports either way in a toast', async () => {
    setClipboard(async () => {
      throw new Error('denied');
    });
    ui(<CopyField label="Tên đăng nhập" value="me" />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sao chép' })));
    expect(screen.queryByRole('button', { name: 'Đã sao chép' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Không sao chép được');

    const writes: string[] = [];
    setClipboard(async (s) => void writes.push(s));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sao chép' })));
    expect(writes).toEqual(['me']);
    expect(screen.getByRole('button', { name: 'Đã sao chép' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Đã sao chép');
  });

  it('clicking anywhere on the row copies; a secret says the clipboard clears itself', async () => {
    const writes: string[] = [];
    setClipboard(async (s) => void writes.push(s));
    ui(<CopyField label="Mã" value="s3cret" secret />);
    await act(async () => fireEvent.click(screen.getByText('s3cret')));
    expect(writes).toEqual(['s3cret']);
    expect(screen.getByRole('status').textContent).toBe('Đã sao chép, tự xóa sau 30 giây');
  });
});

describe('PasswordField', () => {
  it('hides the password until shown, then shows exactly it; large type spells it out', async () => {
    const user = userEvent.setup();
    ui(<PasswordField label="Mật khẩu" value="p@ss🔐 9" />);
    expect(screen.getByTestId('password-value').textContent).toBe('••••••••••••');
    await user.click(screen.getByRole('button', { name: 'Hiện' }));
    expect(screen.getByTestId('password-value').textContent).toBe('p@ss🔐 9');
    await user.click(screen.getByRole('button', { name: 'Ẩn' }));
    expect(screen.getByTestId('password-value').textContent).not.toContain('p@ss');

    await user.click(screen.getByRole('button', { name: 'Chữ lớn' }));
    const cells = screen.getByTestId('large-type').children;
    expect(cells).toHaveLength(7); // one per character, the emoji counted once
    expect(cells[4]!.textContent).toBe('🔐5');
  });
});

describe('TotpField', () => {
  it('drops the old code at once when the key changes, and flags an invalid key', async () => {
    const { rerender } = ui(<TotpField secret="GEZDGNBVGY3TQOJQ" />);
    const first = await screen.findByTestId('totp-code');
    expect(first.textContent).toMatch(/^\d{3} \d{3}$/);
    const before = first.textContent;

    rerender(
      <ToastProvider>
        <TotpField secret="not a valid key!" />
      </ToastProvider>,
    );
    expect(screen.queryByTestId('totp-code')).toBeNull();
    expect(screen.getByText('Khóa 2FA không hợp lệ.')).toBeTruthy();

    rerender(
      <ToastProvider>
        <TotpField secret="JBSWY3DPEHPK3PXP" />
      </ToastProvider>,
    );
    expect(screen.queryByText(before!)).toBeNull(); // never shows the previous item's code
    expect((await screen.findByTestId('totp-code')).textContent).toMatch(/^\d{3} \d{3}$/);
  });
});

describe('ItemView', () => {
  const view = (it: ListItem, over: Partial<Parameters<typeof ItemView>[0]> = {}) =>
    ui(<ItemView item={it} categories={[{ id: 'c1', name: 'Công việc' }]} onBack={noop} onEdit={noop} onTrash={noop} onRestore={noop} onPurge={noop} onToggleFavorite={noop} {...over} />);

  it('one shell for every kind: name as heading, kind and category, the kind’s own fields', () => {
    const login = view(item({ ...emptyLogin(), name: 'Gmail', username: 'an@gmail.com', password: 'pw', categoryId: 'c1', urls: [{ url: 'https://mail.google.com', match: 'host' }], notes: 'dòng 1\ndòng 2' }));
    expect(screen.getByRole('heading', { name: 'Gmail' })).toBeTruthy();
    expect(screen.getByText('Đăng nhập · Công việc')).toBeTruthy();
    for (const name of ['Sao chép username', 'Sao chép mật khẩu', 'Sửa', 'Chuyển vào thùng rác', 'Yêu thích']) expect(screen.getByRole('button', { name })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Mở trang' }).getAttribute('href')).toBe('https://mail.google.com');
    expect(screen.getByText('Địa chỉ trang · Đúng host')).toBeTruthy();
    login.unmount();

    const note = view(item({ ...emptyNote(), name: 'Wifi', notes: 'SSID: x\npass: y' }));
    expect(screen.getByRole('heading', { name: 'Wifi' })).toBeTruthy();
    expect(screen.getByText('Ghi chú bảo mật · Chưa phân loại')).toBeTruthy();
    expect(screen.getByTestId('note-body').textContent).toBe('SSID: x\npass: y');
    note.unmount();

    view(item({ ...emptyProfile(), name: 'Nhà riêng', fullName: 'Nguyễn Văn An', city: 'Đà Nẵng' }));
    expect(screen.getByRole('heading', { name: 'Nhà riêng' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sao chép Họ và tên' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sao chép Email' })).toBeNull(); // empty fields are not listed
    expect(screen.queryByRole('button', { name: 'Yêu thích' })).toBeNull(); // profiles have no favourite flag
  });

  it('header actions call back with the item', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onTrash = vi.fn();
    const onToggleFavorite = vi.fn();
    view(item({ ...emptyLogin(), name: 'Gmail' }), { onEdit, onTrash, onToggleFavorite });
    await user.click(screen.getByRole('button', { name: 'Sửa' }));
    await user.click(screen.getByRole('button', { name: 'Yêu thích' }));
    await user.click(screen.getByRole('button', { name: 'Chuyển vào thùng rác' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onToggleFavorite).toHaveBeenCalledTimes(1);
    expect(onTrash).toHaveBeenCalledExactlyOnceWith('a1');
  });

  it('deleting forever asks in a dialog first: cancel and Escape keep the item, confirm purges it', async () => {
    const user = userEvent.setup();
    const onPurge = vi.fn();
    const onRestore = vi.fn();
    view(item({ ...emptyLogin(), name: 'Gmail' }, '2026-01-02T00:00:00Z'), { onPurge, onRestore });
    expect(screen.queryByRole('button', { name: 'Sửa' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Xóa vĩnh viễn mục này? Không thể hoàn tác.' });
    expect(dialog).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onPurge).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }));
    await user.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }));
    expect(onPurge).toHaveBeenCalledExactlyOnceWith('a1');

    await user.click(screen.getByRole('button', { name: 'Khôi phục' }));
    expect(onRestore).toHaveBeenCalledExactlyOnceWith('a1');
  });
});

describe('ItemForm', () => {
  const form = (over: Partial<Parameters<typeof ItemForm>[0]> = {}) => {
    const props = { kind: 'login' as const, isNew: true, initial: emptyLogin(), categories: [], store: { items: () => [] } as unknown as VaultStore, onSave: vi.fn(async () => {}), onCancel: vi.fn(), onDirtyChange: vi.fn(), ...over };
    ui(<ItemForm {...props} />);
    return props;
  };

  it('reports unsaved changes, and none again once the text is back to where it started', async () => {
    const user = userEvent.setup();
    const p = form();
    expect(p.onDirtyChange).toHaveBeenLastCalledWith(false);
    await user.type(screen.getByLabelText('Tên'), 'G');
    expect(p.onDirtyChange).toHaveBeenLastCalledWith(true);
    await user.clear(screen.getByLabelText('Tên'));
    expect(p.onDirtyChange).toHaveBeenLastCalledWith(false);
  });

  it('saves a tidied login: trimmed addresses, name defaulted from the site', async () => {
    const user = userEvent.setup();
    const p = form();
    await user.click(screen.getByRole('button', { name: 'Thêm địa chỉ' }));
    await user.type(screen.getByLabelText('Địa chỉ trang 1'), '  https://accounts.google.com/login ');
    await user.click(screen.getByRole('button', { name: 'Thêm địa chỉ' })); // left empty: dropped
    await user.type(screen.getByLabelText('Username'), 'an');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(p.onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ kind: 'login', name: 'google.com', username: 'an', urls: [{ url: 'https://accounts.google.com/login', match: 'domain' }], totp: undefined }));
  });

  it('refuses an invalid 2FA key and shows a failed save in plain words', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    form({ onSave });
    await user.type(screen.getByLabelText('Khóa 2FA (TOTP)'), 'not a secret');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(screen.getByRole('alert').textContent).toBe('Khóa 2FA không hợp lệ.');
    expect(onSave).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Khóa 2FA (TOTP)'));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(screen.getByRole('alert').textContent).toBe('Không lưu được. Không kết nối được tới máy chủ. Hãy kiểm tra mạng rồi thử lại.');
    expect(screen.getByRole('button', { name: 'Lưu' })).toHaveProperty('disabled', false);
  });

  it('notes and profiles use the same form shell with their own fields', () => {
    form({ kind: 'note', initial: emptyNote(), isNew: false });
    expect(screen.getByRole('heading', { name: 'Sửa ghi chú' })).toBeTruthy();
    expect(screen.getByLabelText('Tiêu đề')).toBeTruthy();
    expect(screen.getByLabelText('Nội dung')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hủy' })).toBeTruthy();
  });
});
