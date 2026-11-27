import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contrast } from './contrast';
import {
  AVATAR_COLORS,
  Button,
  ConfirmDialog,
  Drawer,
  ItemAvatar,
  Menu,
  MenuItem,
  SearchInput,
  Select,
  ToastProvider,
  Tooltip,
  avatarColor,
  useConfirm,
  useToast,
} from './index';

afterEach(() => vi.useRealTimers());

function ToastHarness({ onUndo }: { onUndo?: () => void }) {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.show('Đã sao chép')}>plain</button>
      <button onClick={() => toast.show({ id: 'trash', message: 'Đã chuyển vào thùng rác', action: { label: 'Hoàn tác', onClick: onUndo! } })}>action</button>
      <button onClick={() => toast.show({ message: 'Lỗi đồng bộ', tone: 'danger', duration: 0 })}>sticky</button>
      <button onClick={() => toast.dismiss()}>clear</button>
    </>
  );
}

describe('Toast', () => {
  it('announces as a status and dismisses itself', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText('plain'));
    expect(screen.getByRole('status').textContent).toBe('Đã sao chép');
    act(() => void vi.advanceTimersByTime(3900));
    expect(screen.queryByRole('status')).not.toBeNull();
    act(() => void vi.advanceTimersByTime(200));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('runs the action once and closes', () => {
    vi.useFakeTimers();
    const undo = vi.fn();
    render(
      <ToastProvider>
        <ToastHarness onUndo={undo} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText('action'));
    // An action gets a longer default lifetime.
    act(() => void vi.advanceTimersByTime(5000));
    fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: 'Hoàn tác' }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('replaces a toast with the same id instead of stacking', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <ToastHarness onUndo={() => {}} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText('action'));
    act(() => void vi.advanceTimersByTime(5000));
    fireEvent.click(screen.getByText('action'));
    expect(screen.getAllByRole('status')).toHaveLength(1);
    // The timer restarted: still there 5s after the second show.
    act(() => void vi.advanceTimersByTime(5000));
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('keeps a duration-0 toast until dismissed; pauses while hovered; has a close button when labelled', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider closeLabel="Đóng">
        <ToastHarness />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText('sticky'));
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.getByRole('status').textContent).toContain('Lỗi đồng bộ');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.click(screen.getByText('plain'));
    fireEvent.mouseEnter(screen.getByRole('status'));
    act(() => void vi.advanceTimersByTime(10_000));
    expect(screen.queryByRole('status')).not.toBeNull();
    fireEvent.mouseLeave(screen.getByRole('status'));
    act(() => void vi.advanceTimersByTime(4100));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('fails loudly without a provider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<ToastHarness />)).toThrow(/ToastProvider/);
    spy.mockRestore();
  });
});

describe('ConfirmDialog', () => {
  it('confirms, cancels, and cancels on Escape', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>ask</button>
          <ConfirmDialog open={open} onOpenChange={setOpen} title="Xóa vĩnh viễn?" description="Không thể hoàn tác." confirmLabel="Xóa" cancelLabel="Hủy" tone="danger" onConfirm={onConfirm} />
        </>
      );
    }
    render(<Harness />);
    await user.click(screen.getByText('ask'));
    const dialog = screen.getByRole('alertdialog', { name: 'Xóa vĩnh viễn?' });
    expect(dialog.textContent).toContain('Không thể hoàn tác.');
    // The safe choice has focus, so Enter does not destroy anything.
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Hủy' }));
    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();

    await user.click(screen.getByText('ask'));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();

    await user.click(screen.getByText('ask'));
    await user.click(screen.getByRole('button', { name: 'Xóa' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('useConfirm resolves true on confirm and false on cancel', async () => {
    const user = userEvent.setup();
    const results: boolean[] = [];
    function Harness() {
      const { confirm, dialog } = useConfirm({ cancelLabel: 'Hủy' });
      return (
        <>
          <button onClick={async () => results.push(await confirm({ title: 'Xóa danh mục?', confirmLabel: 'Xóa' }))}>ask</button>
          {dialog}
        </>
      );
    }
    render(<Harness />);
    await user.click(screen.getByText('ask'));
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await user.click(screen.getByText('ask'));
    await user.click(screen.getByRole('button', { name: 'Xóa' }));
    expect(results).toEqual([false, true]);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('Drawer', () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>open</button>
        <Drawer open={open} onOpenChange={setOpen} title="Danh mục" closeLabel="Đóng">
          <button>first</button>
          <button>last</button>
        </Drawer>
      </>
    );
  }

  it('is a named dialog that traps focus', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByText('open'));
    const drawer = screen.getByRole('dialog', { name: 'Danh mục' });
    expect(drawer.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 6; i++) {
      await user.tab();
      expect(drawer.contains(document.activeElement)).toBe(true);
    }
    await user.tab({ shift: true });
    expect(drawer.contains(document.activeElement)).toBe(true);
  });

  it('closes on Escape and with its close button, returning focus to the opener', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByText('open'));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('open')));
    await user.click(screen.getByText('open'));
    await user.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Menu', () => {
  it('opens from its trigger and runs the chosen item', async () => {
    const user = userEvent.setup();
    const lock = vi.fn();
    render(
      <Menu trigger={<Button>Tài khoản</Button>}>
        <MenuItem onSelect={lock} shortcut="Ctrl+L">
          Khóa
        </MenuItem>
        <MenuItem checked>Tiếng Việt</MenuItem>
        <MenuItem disabled onSelect={lock}>
          Tắt
        </MenuItem>
      </Menu>,
    );
    await user.click(screen.getByRole('button', { name: 'Tài khoản' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(3);
    await user.click(screen.getByRole('menuitem', { name: /Khóa/ }));
    expect(lock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('Tooltip', () => {
  it('shows the label and shortcut keys on focus', async () => {
    const user = userEvent.setup();
    render(
      <Tooltip label="Tìm nhanh" shortcut={['Ctrl', 'K']} delay={0}>
        <button>go</button>
      </Tooltip>,
    );
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('Tìm nhanh');
    expect(tip.textContent).toContain('Ctrl');
    expect(tip.textContent).toContain('K');
  });
});

describe('SearchInput', () => {
  it('is a searchbox that reports typing and clears', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [q, setQ] = useState('');
      return <SearchInput value={q} onValueChange={setQ} aria-label="Tìm kiếm" clearLabel="Xóa tìm kiếm" shortcut="/" />;
    }
    render(<Harness />);
    const box = screen.getByRole('searchbox', { name: 'Tìm kiếm' }) as HTMLInputElement;
    expect(screen.queryByRole('button', { name: 'Xóa tìm kiếm' })).toBeNull();
    await user.type(box, 'git');
    expect(box.value).toBe('git');
    await user.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    expect(box.value).toBe('');
  });
});

describe('Select', () => {
  it('renders options and reports the choice', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Select
        aria-label="Sắp xếp"
        defaultValue="name"
        onChange={(e) => onChange(e.target.value)}
        options={[
          { value: 'name', label: 'Tên' },
          { value: 'recent', label: 'Mới sửa' },
        ]}
      />,
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sắp xếp' }), 'recent');
    expect(onChange).toHaveBeenCalledWith('recent');
  });
});

describe('ItemAvatar', () => {
  it('shows the first letter, including Vietnamese letters, and a stable colour', () => {
    const { container } = render(<ItemAvatar name="đà lạt" />);
    expect(container.textContent).toBe('Đ');
    expect(avatarColor('github.com')).toBe(avatarColor('github.com'));
    expect(render(<ItemAvatar name="  " />).container.textContent).toBe('?');
  });
  it('keeps white text readable on every colour', () => {
    for (const c of AVATAR_COLORS) expect(contrast('#ffffff', c), c).toBeGreaterThanOrEqual(4.5);
  });
});
