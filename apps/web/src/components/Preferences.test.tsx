import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TooltipProvider } from '@my-password/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLang, setLang } from '../i18n';
import { getTheme, setTheme } from '../theme';
import { Preferences } from './Preferences';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }));
});
afterEach(() => {
  setLang('vi');
  setTheme('system');
  vi.unstubAllGlobals();
});

describe('Preferences', () => {
  it('has a language button and a theme button, each with a short list of its own', async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider>
        <Preferences />
      </TooltipProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Ngôn ngữ' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(6);
    await user.click(screen.getByRole('menuitem', { name: 'English' }));
    expect(getLang()).toBe('en');

    await user.click(screen.getByRole('button', { name: 'Theme' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(3);
    await user.click(screen.getByRole('menuitem', { name: 'Dark' }));
    expect(getTheme()).toBe('dark');
  });
});
