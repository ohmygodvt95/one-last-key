import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { type CommandGroup, CommandPalette } from './index';

const HINTS = { navigate: 'chọn', select: 'mở', actions: 'thao tác', back: 'quay lại', close: 'đóng' };

function Harness({ spy, onClose }: { spy: (what: string) => void; onClose?: () => void }) {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState('');
  const all: CommandGroup[] = [
    {
      id: 'items',
      heading: 'Mục',
      items: [
        { id: 'gh', name: 'GitHub', title: 'GitHub', subtitle: 'octo', onSelect: () => spy('open gh'), actions: [{ id: 'u', label: 'Sao chép username', onSelect: () => spy('user gh') }, { id: 'p', label: 'Sao chép mật khẩu', onSelect: () => spy('pass gh') }] },
        { id: 'gm', name: 'Gmail', title: 'Gmail', onSelect: () => spy('open gm') },
      ],
    },
    { id: 'cmd', heading: 'Lệnh', items: [{ id: 'lock', title: 'Khóa', onSelect: () => spy('lock') }] },
  ];
  const groups = all.map((g) => ({ ...g, items: g.items.filter((i) => String(i.title).toLowerCase().includes(query.toLowerCase())) }));
  return (
    <CommandPalette
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) onClose?.();
      }}
      label="Tìm nhanh"
      placeholder="Tìm mục hoặc lệnh…"
      query={query}
      onQueryChange={setQuery}
      groups={groups}
      emptyText="Không có kết quả"
      hints={HINTS}
      actionsLabel="Thao tác"
    />
  );
}

const selected = () => screen.getAllByRole('option').find((o) => o.getAttribute('aria-selected') === 'true')?.textContent;

describe('CommandPalette', () => {
  it('focuses the input, lists groups, and moves with the arrow keys (wrapping)', async () => {
    const user = userEvent.setup();
    render(<Harness spy={() => {}} />);
    const input = screen.getByRole('combobox', { name: 'Tìm nhanh' });
    expect(document.activeElement).toBe(input);
    expect(screen.getAllByRole('option')).toHaveLength(3);
    expect(within(screen.getByRole('group', { name: 'Lệnh' })).getByRole('option').textContent).toBe('Khóa');
    expect(selected()).toContain('GitHub');
    expect(input.getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option')[0]!.id);

    await user.keyboard('{ArrowDown}');
    expect(selected()).toContain('Gmail');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(selected()).toContain('GitHub'); // wrapped
    await user.keyboard('{ArrowUp}');
    expect(selected()).toBe('Khóa');
  });

  it('Enter runs the selected item and closes', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    const onClose = vi.fn();
    render(<Harness spy={spy} onClose={onClose} />);
    await user.keyboard('gm');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await user.keyboard('{Enter}');
    expect(spy).toHaveBeenCalledExactlyOnceWith('open gm');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('→ shows the item actions, ← and Esc go back, Enter runs an action', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Harness spy={spy} />);
    await user.keyboard('{ArrowRight}');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Sao chép username', 'Sao chép mật khẩu']);
    await user.keyboard('{ArrowLeft}');
    expect(screen.getAllByRole('option')).toHaveLength(3);

    await user.keyboard('{ArrowRight}{Escape}');
    expect(screen.getByRole('dialog')).toBeTruthy(); // Esc only left the actions
    expect(screen.getAllByRole('option')).toHaveLength(3);

    await user.keyboard('{ArrowRight}{ArrowDown}{Enter}');
    expect(spy).toHaveBeenCalledExactlyOnceWith('pass gh');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('→ inside typed text moves the caret instead; an item without actions ignores it', async () => {
    const user = userEvent.setup();
    render(<Harness spy={() => {}} />);
    await user.keyboard('g{ArrowLeft}{ArrowRight}');
    expect(screen.getAllByRole('option')).toHaveLength(2); // still the item list
    await user.keyboard('m{ArrowRight}');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Gmail']);
  });

  it('shows the empty text, closes on Esc and on Ctrl+K, and a click runs the row', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    const { unmount } = render(<Harness spy={spy} />);
    await user.keyboard('zzz');
    expect(screen.getByText('Không có kết quả')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    unmount();

    render(<Harness spy={spy} />);
    await user.keyboard('{Control>}k{/Control}');
    expect(screen.queryByRole('dialog')).toBeNull();

    render(<Harness spy={spy} />);
    await user.click(screen.getByRole('option', { name: /Khóa/ }));
    expect(spy).toHaveBeenCalledExactlyOnceWith('lock');
  });
});
