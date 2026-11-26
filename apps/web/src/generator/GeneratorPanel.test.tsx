import { DEFAULT_GENERATOR, EFF_WORDS, type GeneratorOptions } from '@my-password/core';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { GeneratorPanel } from './GeneratorPanel';

function Harness({ onUse, initial = DEFAULT_GENERATOR }: { onUse?: (p: string) => void; initial?: GeneratorOptions }) {
  const [o, setO] = useState(initial);
  return <GeneratorPanel value={o} onChange={setO} onUse={onUse} />;
}
const output = () => screen.getByTestId('generated-password').textContent ?? '';

describe('GeneratorPanel', () => {
  it('regenerates when options change and respects length', () => {
    render(<Harness />);
    expect(output()).toHaveLength(20);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Độ dài' }), { target: { value: '32' } });
    expect(output()).toHaveLength(32);
    const before = output();
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lại' }));
    expect(output()).toHaveLength(32);
    expect(output()).not.toBe(before);
  });

  it('only digits when other classes are off, and last class cannot be disabled', () => {
    render(<Harness />);
    for (const name of ['Chữ hoa (A-Z)', 'Chữ thường (a-z)', 'Ký hiệu (!@#…)']) fireEvent.click(screen.getByRole('switch', { name }));
    expect(output()).toMatch(/^[0-9]{20}$/);
    expect((screen.getByRole('switch', { name: 'Chữ số (0-9)' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('minimums are clamped to length', () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Độ dài' }), { target: { value: '8' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Số chữ số tối thiểu' }), { target: { value: '50' } });
    fireEvent.blur(screen.getByRole('spinbutton', { name: 'Số chữ số tối thiểu' }));
    const minDigits = Number((screen.getByRole('spinbutton', { name: 'Số chữ số tối thiểu' }) as HTMLInputElement).value);
    expect(minDigits).toBeLessThanOrEqual(5);
    expect(output()).toHaveLength(8);
    expect(output().replace(/[^0-9]/g, '').length).toBeGreaterThanOrEqual(minDigits);
  });

  it('use passes the password', () => {
    const onUse = vi.fn();
    render(<Harness onUse={onUse} />);
    const shown = output();
    fireEvent.click(screen.getByRole('button', { name: 'Dùng mật khẩu này' }));
    expect(onUse).toHaveBeenCalledWith(shown);
  });

  it('passphrase mode shows words', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('radio', { name: 'Cụm từ' }));
    const words = output().split('-');
    expect(words).toHaveLength(5);
    for (const w of words) expect(EFF_WORDS).toContain(w);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Số từ' }), { target: { value: '7' } });
    expect(output().split('-')).toHaveLength(7);
  });

  it('length and word count can be typed key by key', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const length = screen.getByRole('spinbutton', { name: 'Độ dài' });
    await user.clear(length);
    await user.type(length, '16');
    expect(output()).toHaveLength(16);
    await user.clear(length);
    await user.type(length, '120');
    expect(output()).toHaveLength(120);
    // Out-of-range text is corrected when the field loses focus.
    await user.clear(length);
    await user.type(length, '3');
    await user.tab();
    expect((length as HTMLInputElement).value).toBe('8');
    expect(output()).toHaveLength(8);

    await user.click(screen.getByRole('radio', { name: 'Cụm từ' }));
    const words = screen.getByRole('spinbutton', { name: 'Số từ' });
    await user.clear(words);
    await user.type(words, '10');
    expect(output().split('-')).toHaveLength(10);
  });

  it('does not claim "copied" when the clipboard write fails', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('denied'); }, readText: async () => '' }, configurable: true });
    const onCopy = vi.fn();
    render(<GeneratorPanel value={DEFAULT_GENERATOR} onChange={() => {}} onCopy={onCopy} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sao chép' }));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('button', { name: 'Đã sao chép' })).toBeNull();
    expect(onCopy).not.toHaveBeenCalled();
  });

  it('shows the entropy', () => {
    render(<Harness />);
    expect(screen.getByTestId('entropy').textContent).toMatch(/1[23]\d bit/);
  });
});
