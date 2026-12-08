import { BookOpen, Keyboard, Lock, LogOut, RefreshCw, Settings, Sparkles } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '../components/ui';
import { getLang, setLang, useT } from '../i18n';
import { LANGS, LANG_NAMES } from '../langs';
import { useSession } from '../session';
import { type Theme, getTheme, setTheme } from '../theme';

/**
 * Everything about the signed-in person and this device in one menu: who is signed in, sync,
 * theme, language, shortcuts, the user guide and its tour, settings, lock and sign out.
 */
export function AccountMenu({
  trigger,
  align = 'start',
  onSync,
  onShortcuts,
  onSettings,
  onGuide,
  onTour,
}: {
  trigger: ReactElement;
  align?: 'start' | 'end';
  onSync: () => void;
  onShortcuts: () => void;
  onSettings: () => void;
  onGuide: () => void;
  onTour: () => void;
}) {
  const t = useT();
  const s = useSession();
  const [theme, setThemeState] = useState<Theme>(getTheme());
  const lang = getLang();
  const pickTheme = (v: Theme) => {
    setTheme(v);
    setThemeState(v);
  };
  return (
    <Menu trigger={trigger} align={align} className="w-64">
      <div className="px-2 pt-1.5 pb-2">
        <div className="text-xs text-fg-subtle">{t.signedInAs}</div>
        <div className="truncate text-sm font-medium">{s.account?.email}</div>
      </div>
      <MenuSeparator />
      <MenuItem icon={<RefreshCw size={15} />} onSelect={onSync}>
        {t.sync}
      </MenuItem>
      <MenuItem icon={<Keyboard size={15} />} shortcut="?" onSelect={onShortcuts}>
        {t.shortcuts}
      </MenuItem>
      <MenuItem icon={<BookOpen size={15} />} onSelect={onGuide}>
        {t.guide.title}
      </MenuItem>
      <MenuItem icon={<Sparkles size={15} />} onSelect={onTour}>
        {t.tour.replay}
      </MenuItem>
      <MenuItem icon={<Settings size={15} />} onSelect={onSettings}>
        {t.settings}
      </MenuItem>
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
      <MenuLabel>{t.language}</MenuLabel>
      {LANGS.map((l) => (
        <MenuItem key={l} checked={lang === l} onSelect={() => setLang(l)}>
          <span lang={l}>{LANG_NAMES[l]}</span>
        </MenuItem>
      ))}
      <MenuSeparator />
      <MenuItem icon={<Lock size={15} />} onSelect={() => s.lock()}>
        {t.lock}
      </MenuItem>
      <MenuItem icon={<LogOut size={15} />} onSelect={() => void s.signOut()}>
        {t.signOut}
      </MenuItem>
    </Menu>
  );
}
