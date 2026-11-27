import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DetailHeader, DetailShell, FieldGroup, FieldRow, PasswordText, StrengthBar } from './index';

describe('FieldRow', () => {
  it('the whole row is one button; side actions do not trigger it', async () => {
    const user = userEvent.setup();
    const onCopy = vi.fn();
    const onReveal = vi.fn();
    render(
      <FieldGroup title="Đăng nhập">
        <FieldRow label="Username" onActivate={onCopy} activateLabel="Sao chép username" hint="Sao chép" actions={<button onClick={onReveal}>Hiện</button>}>
          an.nguyen
        </FieldRow>
      </FieldGroup>,
    );
    await user.click(screen.getByText('an.nguyen'));
    expect(onCopy).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Hiện' }));
    expect(onReveal).toHaveBeenCalledTimes(1);
    expect(onCopy).toHaveBeenCalledTimes(1);

    // Keyboard: the row is reachable and Enter activates it.
    screen.getByRole('button', { name: 'Sao chép username' }).focus();
    await user.keyboard('{Enter}');
    expect(onCopy).toHaveBeenCalledTimes(2);
  });

  it('without onActivate it is plain text, and `status` replaces the hover hint', () => {
    render(
      <FieldRow label="Ghi chú" hint="Sao chép" status="Đã sao chép">
        nội dung
      </FieldRow>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Đã sao chép')).toBeTruthy();
    expect(screen.queryByText('Sao chép')).toBeNull();
  });
});

describe('PasswordText', () => {
  it('keeps the exact text (astral characters included) and marks digits and symbols', () => {
    const value = 'aB3$ p@ss🔐ệ9';
    const { container } = render(<PasswordText value={value} />);
    expect(container.textContent).toBe(value);
    const tone = (ch: string) => [...container.querySelectorAll('span span')].find((s) => s.textContent === ch)?.className ?? '';
    expect(tone('3')).toContain('text-accent-text');
    expect(tone('$')).toContain('text-fg-subtle');
    expect(tone('🔐')).toContain('text-fg-subtle');
    expect(tone('a')).toBe('');
    expect(tone('ệ')).toBe('');
  });
});

describe('StrengthBar', () => {
  it('shows its label and clamps the score', () => {
    const { container, rerender } = render(<StrengthBar score={9} label="Rất mạnh" />);
    expect(screen.getByText('Rất mạnh')).toBeTruthy();
    expect(container.querySelectorAll('.bg-success')).toHaveLength(4);
    rerender(<StrengthBar score={0} label="Rất yếu" />);
    expect(container.querySelectorAll('.bg-danger')).toHaveLength(1);
  });
});

describe('DetailShell', () => {
  it('renders the title as a heading next to its actions', () => {
    render(
      <DetailShell header={<DetailHeader title="GitHub" subtitle="Công việc" actions={<button>Sửa</button>} />}>
        <p>body</p>
      </DetailShell>,
    );
    expect(screen.getByRole('heading', { name: 'GitHub' })).toBeTruthy();
    expect(screen.getByText('Công việc')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sửa' })).toBeTruthy();
  });
});
