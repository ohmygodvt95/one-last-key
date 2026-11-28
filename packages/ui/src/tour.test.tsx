import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Tour, type TourStep, findTourTarget, placeTour } from './tour';

const VIEW = { width: 1280, height: 800 };
const SIZE = { width: 320, height: 160 };

describe('placeTour', () => {
  it('centres a step that has no target', () => {
    expect(placeTour(null, SIZE, VIEW)).toEqual({ side: 'center', top: 320, left: 480 });
  });

  it('goes below the target when there is room, centred on it', () => {
    const p = placeTour({ top: 10, left: 600, width: 80, height: 32 }, SIZE, VIEW);
    expect(p).toEqual({ side: 'bottom', top: 10 + 32 + 14, left: 600 + 40 - 160 });
  });

  it('flips above a target at the bottom edge', () => {
    const p = placeTour({ top: 740, left: 20, width: 200, height: 32 }, SIZE, VIEW);
    expect(p.side).toBe('top');
    expect(p.top).toBe(740 - 14 - 160);
    expect(p.left).toBe(12); // kept inside the left margin
  });

  it('goes beside a tall target (a sidebar)', () => {
    const p = placeTour({ top: 0, left: 0, width: 240, height: 800 }, SIZE, VIEW);
    expect(p).toEqual({ side: 'right', top: 320, left: 240 + 14 });
  });

  it('tries the preferred side first and falls back when it has no room', () => {
    const row = { top: 300, left: 8, width: 224, height: 32 };
    expect(placeTour(row, SIZE, VIEW, { prefer: 'right' }).side).toBe('right');
    expect(placeTour(row, SIZE, VIEW, { prefer: 'left' }).side).toBe('bottom');
  });

  it('never leaves the viewport, on a phone too', () => {
    const phone = { width: 390, height: 844 };
    const size = { width: 366, height: 190 };
    for (const target of [
      { top: 12, left: 340, width: 32, height: 32 },
      { top: 12, left: 8, width: 32, height: 32 },
      { top: 790, left: 180, width: 40, height: 40 },
      { top: 56, left: 0, width: 390, height: 788 }, // a full-screen list: no side has room
    ]) {
      const p = placeTour(target, size, phone);
      expect(p.left).toBeGreaterThanOrEqual(12);
      expect(p.left + size.width).toBeLessThanOrEqual(phone.width - 12);
      expect(p.top).toBeGreaterThanOrEqual(12);
      expect(p.top + size.height).toBeLessThanOrEqual(phone.height - 12);
    }
    expect(placeTour({ top: 56, left: 0, width: 390, height: 788 }, size, phone).side).toBe('over');
  });
});

const labels = { back: 'Quay lại', next: 'Tiếp', done: 'Xong', skip: 'Bỏ qua', step: (n: number, total: number) => `Bước ${n} trên ${total}` };

/** jsdom lays nothing out: give chosen elements a box so they count as on screen. */
function box(el: Element, r = { top: 100, left: 100, width: 120, height: 32 }) {
  el.getBoundingClientRect = () => ({ ...r, right: r.left + r.width, bottom: r.top + r.height, x: r.left, y: r.top, toJSON: () => r }) as DOMRect;
}

const STEPS: TourStep[] = [
  { id: 'welcome', title: 'Chào mừng', body: 'Một vòng ngắn.' },
  { id: 'add', title: 'Thêm mục', body: 'Bấm Thêm.', target: '#add' },
  { id: 'health', title: 'Kiểm tra mật khẩu', body: 'Xem mật khẩu yếu.', target: ['#health', '#menu'], optional: true },
  { id: 'gone', title: 'Chỉ trên máy tính', body: 'Không có ở đây.', target: '#nowhere', optional: true },
  { id: 'guide', title: 'Hướng dẫn', body: 'Xem lại bất cứ lúc nào.', target: '#missing' },
];

function Page({ onClose }: { onClose: (how: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button id="start" onClick={() => setOpen(true)}>
        start
      </button>
      <button id="add">Thêm</button>
      <button id="menu">Menu</button>
      <Tour
        open={open}
        steps={STEPS}
        labels={labels}
        onClose={(how) => {
          setOpen(false);
          onClose(how);
        }}
      />
    </>
  );
}

async function start(onClose = vi.fn()) {
  const user = userEvent.setup();
  render(<Page onClose={onClose} />);
  box(document.getElementById('add')!);
  box(document.getElementById('menu')!, { top: 10, left: 10, width: 32, height: 32 });
  await user.click(screen.getByText('start'));
  return { user, onClose };
}

describe('Tour', () => {
  beforeEach(() => {
    Object.assign(window, { innerWidth: 1280, innerHeight: 800 });
  });
  afterEach(() => vi.restoreAllMocks());

  it('finds the first target that is on screen', () => {
    render(<Page onClose={() => {}} />);
    expect(findTourTarget({ target: ['#add', '#menu'] })).toBeNull(); // nothing has a size yet
    box(document.getElementById('menu')!);
    expect(findTourTarget({ target: ['#add', '#menu'] })?.id).toBe('menu');
    expect(findTourTarget({})).toBeNull();
  });

  it('is a dialog named by the step, with the position, and focus on the main button', async () => {
    await start();
    const dialog = screen.getByRole('dialog', { name: 'Chào mừng' });
    expect(dialog.textContent).toContain('Một vòng ngắn.');
    expect(dialog.textContent).toContain('1/4'); // the optional step without a target is left out
    expect(dialog.textContent).toContain('Bước 1 trên 4');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Tiếp' }));
    expect(screen.queryByRole('button', { name: 'Quay lại' })).toBeNull();
  });

  it('walks forward and back with the buttons, Enter and the arrow keys', async () => {
    const { user } = await start();
    await user.click(screen.getByRole('button', { name: 'Tiếp' }));
    expect(screen.getByRole('dialog', { name: 'Thêm mục' }).getAttribute('data-tour-step')).toBe('add');
    expect(document.querySelector('[data-tour-spotlight]')).not.toBeNull();
    await user.keyboard('{Enter}'); // focus is on Next again
    expect(screen.getByRole('dialog', { name: 'Kiểm tra mật khẩu' })).toBeTruthy(); // falls back to its second target
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('dialog', { name: 'Thêm mục' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Quay lại' }));
    expect(screen.getByRole('dialog', { name: 'Chào mừng' })).toBeTruthy();
    await user.keyboard('{ArrowLeft}'); // already first
    expect(screen.getByRole('dialog', { name: 'Chào mừng' })).toBeTruthy();
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(screen.getByRole('dialog', { name: 'Hướng dẫn' }).textContent).toContain('4/4');
  });

  it('shows a step whose target is missing in the centre instead of pointing at nothing', async () => {
    const { user } = await start();
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(screen.getByRole('dialog', { name: 'Hướng dẫn' }).getAttribute('data-side')).toBe('center');
    expect(document.querySelector('[data-tour-spotlight]')).toBeNull();
  });

  it('ends with Done on the last step and gives focus back', async () => {
    const { user, onClose } = await start();
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(screen.queryByRole('button', { name: 'Bỏ qua' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Xong' }));
    expect(onClose).toHaveBeenCalledWith('done');
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('start')));
  });

  it('ends with Skip and with Escape', async () => {
    const { user, onClose } = await start();
    await user.click(screen.getByRole('button', { name: 'Bỏ qua' }));
    expect(onClose).toHaveBeenLastCalledWith('skip');
    await user.click(screen.getByText('start'));
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenLastCalledWith('skip');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the page behind out of reach and ignores clicks on it', async () => {
    const { user, onClose } = await start();
    expect(document.body.style.pointerEvents).toBe('none');
    fireEvent.pointerDown(document.body);
    fireEvent.mouseDown(document.body);
    fireEvent.click(document.body);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
