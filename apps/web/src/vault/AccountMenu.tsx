import { BookOpen, Keyboard, Languages, Lock, LogOut, RefreshCw, Settings, Sparkles } from 'lucide-react';
import type { ReactElement } from 'react';
import { LanguageItems, THEME_ICONS, ThemeItems, themeLabel, useTheme } from '../components/Preferences';
import { Menu, MenuItem, MenuSeparator, MenuSub } from '../components/ui';
import { getLang, useT } from '../i18n';
import { LANG_NAMES } from '../langs';
import { useSession } from '../session';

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
  const [theme, pickTheme] = useTheme();
  const ThemeIcon = THEME_ICONS[theme];
  const lang = getLang();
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
      <MenuSub icon={<ThemeIcon size={15} />} label={t.theme} value={themeLabel(t, theme)}>
        <ThemeItems theme={theme} onPick={pickTheme} />
      </MenuSub>
      <MenuSub icon={<Languages size={15} />} label={t.language} value={<span lang={lang}>{LANG_NAMES[lang]}</span>}>
        <LanguageItems />
      </MenuSub>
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
