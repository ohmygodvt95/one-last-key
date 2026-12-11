import { Languages, Monitor, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { getLang, setLang, useT } from '../i18n';
import { LANGS, LANG_NAMES } from '../langs';
import { type Theme, getTheme, setTheme } from '../theme';
import { IconButton, Menu, MenuItem } from './ui';

export const THEME_ICONS = { light: Sun, dark: Moon, system: Monitor } as const;

/** The theme as it is now, and a setter that re-renders the caller. */
export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setState] = useState<Theme>(getTheme());
  return [
    theme,
    (v) => {
      setTheme(v);
      setState(v);
    },
  ];
}

export function themeLabel(t: ReturnType<typeof useT>, v: Theme): string {
  return v === 'light' ? t.themeLight : v === 'dark' ? t.themeDark : t.themeSystem;
}

/** Light, dark, system: menu items for a theme menu or submenu. */
export function ThemeItems({ theme, onPick }: { theme: Theme; onPick: (t: Theme) => void }) {
  const t = useT();
  return (['light', 'dark', 'system'] as const).map((v) => {
    const Icon = THEME_ICONS[v];
    return (
      <MenuItem key={v} icon={<Icon size={15} />} checked={theme === v} onSelect={() => onPick(v)}>
        {themeLabel(t, v)}
      </MenuItem>
    );
  });
}

/** Every language, each in its own name: menu items for a language menu or submenu. */
export function LanguageItems() {
  const lang = getLang();
  return LANGS.map((l) => (
    <MenuItem key={l} checked={lang === l} onSelect={() => setLang(l)}>
      <span lang={l}>{LANG_NAMES[l]}</span>
    </MenuItem>
  ));
}

/** Language and theme for pages outside the vault (landing, sign-in): one button each. */
export function Preferences() {
  const t = useT();
  const [theme, pickTheme] = useTheme();
  const ThemeIcon = THEME_ICONS[theme];
  return (
    <div className="flex items-center gap-0.5">
      <Menu
        trigger={
          <IconButton label={t.language}>
            <Languages size={17} />
          </IconButton>
        }
      >
        <LanguageItems />
      </Menu>
      <Menu
        trigger={
          <IconButton label={t.theme}>
            <ThemeIcon size={17} />
          </IconButton>
        }
      >
        <ThemeItems theme={theme} onPick={pickTheme} />
      </Menu>
    </div>
  );
}
