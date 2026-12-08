import { Settings2 } from 'lucide-react';
import { useState } from 'react';
import { getLang, setLang, useT } from '../i18n';
import { LANGS, LANG_NAMES } from '../langs';
import { type Theme, getTheme, setTheme } from '../theme';
import { IconButton, Menu, MenuItem, MenuLabel, MenuSeparator } from './ui';

export function Preferences() {
  const t = useT();
  const [theme, setThemeState] = useState<Theme>(getTheme());
  const lang = getLang();
  const pickTheme = (v: Theme) => {
    setTheme(v);
    setThemeState(v);
  };
  return (
    <Menu
      trigger={
        <IconButton label={`${t.language} / ${t.theme}`}>
          <Settings2 size={17} />
        </IconButton>
      }
    >
      <MenuLabel>{t.language}</MenuLabel>
      {LANGS.map((l) => (
        <MenuItem key={l} checked={lang === l} onSelect={() => setLang(l)}>
          <span lang={l}>{LANG_NAMES[l]}</span>
        </MenuItem>
      ))}
      <MenuSeparator />
      <MenuLabel>{t.theme}</MenuLabel>
      {(
        [
          ['light', t.themeLight],
          ['dark', t.themeDark],
          ['system', t.themeSystem],
        ] as const
      ).map(([v, label]) => (
        <MenuItem key={v} checked={theme === v} onSelect={() => pickTheme(v)}>
          {label}
        </MenuItem>
      ))}
    </Menu>
  );
}
