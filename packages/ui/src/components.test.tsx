import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contrast } from './contrast';
import {
  AVATAR_COLORS,
  Button,
  ConfirmDialog,
  Dialog,
  Drawer,
  IconButton,
  ItemAvatar,
  Menu,
  MenuItem,
  MenuSub,
  SearchInput,
  Select,
  ToastProvider,
  Tooltip,
  TooltipProvider,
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

  it('keeps a pick-one list in a submenu: one row with the current value, the choices beside it', async () => {
    const user = userEvent.setup();
    const pick = vi.fn();
    render(
      <Menu trigger={<Button>Tài khoản</Button>}>
        <MenuItem>Đồng bộ</MenuItem>
        <MenuSub label="Ngôn ngữ" value="Tiếng Việt">
          <MenuItem checked>Tiếng Việt</MenuItem>
          <MenuItem onSelect={pick}>English</MenuItem>
        </MenuSub>
      </Menu>,
    );
    await user.click(screen.getByRole('button', { name: 'Tài khoản' }));
    expect(screen.queryByRole('menuitem', { name: 'English' })).toBeNull();
    const row = screen.getByRole('menuitem', { name: /Ngôn ngữ/ });
    expect(row.textContent).toContain('Tiếng Việt');
    expect(row.getAttribute('aria-haspopup')).toBe('menu');
    row.focus();
    await user.keyboard('{ArrowRight}');
    await user.click(await screen.findByRole('menuitem', { name: 'English' }));
    expect(pick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('MenuSub inline', () => {
  it('opens its list in place, inside the menu, for a menu too narrow for a side menu', async () => {
    const user = userEvent.setup();
    const pick = vi.fn();
    render(
      <Menu trigger={<Button>Tài khoản</Button>}>
        <MenuSub inline label="Ngôn ngữ" value="Tiếng Việt">
          <MenuItem checked>Tiếng Việt</MenuItem>
          <MenuItem onSelect={pick}>English</MenuItem>
        </MenuSub>
      </Menu>,
    );
    await user.click(screen.getByRole('button', { name: 'Tài khoản' }));
    const row = screen.getByRole('menuitem', { name: /Ngôn ngữ/ });
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menuitem', { name: 'English' })).toBeNull();
    await user.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('menu')).toHaveLength(1); // the same menu, not a second one
    await user.click(screen.getByRole('menuitem', { name: 'English' }));
    expect(pick).toHaveBeenCalledTimes(1);
  });
});

describe('Tooltip', () => {
  it('shows the label and shortcut keys on keyboard focus and closes on Escape', async () => {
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
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });

  it('opens on hover after the delay and at once on the neighbour (one shared provider)', async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider delay={150}>
        <Tooltip label="Một">
          <button>a</button>
        </Tooltip>
        <Tooltip label="Hai">
          <button>b</button>
        </Tooltip>
      </TooltipProvider>,
    );
    await user.hover(screen.getByRole('button', { name: 'a' }));
    expect(screen.queryByRole('tooltip')).toBeNull(); // not before the delay
    expect((await screen.findByRole('tooltip')).textContent).toBe('Một');
    await user.unhover(screen.getByRole('button', { name: 'a' }));
    await user.hover(screen.getByRole('button', { name: 'b' }));
    expect(screen.getByRole('tooltip').textContent).toBe('Hai'); // no second wait
  });

  it('does not hold Escape back from the dialog under it', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <TooltipProvider delay={0}>
          <Dialog open={open} onOpenChange={setOpen} title="Phím tắt" closeLabel="Đóng">
            <Tooltip label="Sao chép">
              <button>copy</button>
            </Tooltip>
          </Dialog>
        </TooltipProvider>
      );
    }
    render(<Harness />);
    await user.hover(screen.getByRole('button', { name: 'copy' }));
    await screen.findByRole('tooltip');
    await user.keyboard('{Escape}'); // one press closes the tooltip and the dialog
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('does not open for a touch pointer', async () => {
    render(
      <Tooltip label="Khóa" delay={0}>
        <button>lock</button>
      </Tooltip>,
    );
    const b = screen.getByRole('button', { name: 'lock' });
    fireEvent.pointerMove(b, { pointerType: 'touch' });
    fireEvent.pointerDown(b, { pointerType: 'touch' });
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});

describe('IconButton', () => {
  it('is named by aria-label, has no native title, and shows its label as a tooltip', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <TooltipProvider delay={0}>
        <IconButton label="Khóa" shortcut={['Ctrl', 'L']} onClick={onClick}>
          <svg />
        </IconButton>
      </TooltipProvider>,
    );
    const b = screen.getByRole('button', { name: 'Khóa' });
    expect(b.getAttribute('aria-label')).toBe('Khóa');
    expect(b.hasAttribute('title')).toBe(false);
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('Khóa');
    expect(tip.textContent).toContain('Ctrl');
    await user.click(b);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('can go without a tooltip and still keeps its name', async () => {
    const user = userEvent.setup();
    render(
      <IconButton label="Đóng" tooltip={false}>
        <svg />
      </IconButton>,
    );
    await user.tab();
    expect(screen.getByRole('button', { name: 'Đóng' })).toBe(document.activeElement);
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('works as the trigger of a menu', async () => {
    const user = userEvent.setup();
    render(
      <Menu
        trigger={
          <IconButton label="Tùy chọn khác">
            <svg />
          </IconButton>
        }
      >
        <MenuItem>Nhân bản</MenuItem>
      </Menu>,
    );
    await user.click(screen.getByRole('button', { name: 'Tùy chọn khác' }));
    expect(screen.getByRole('menuitem', { name: 'Nhân bản' })).toBeTruthy();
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
