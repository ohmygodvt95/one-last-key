import { DropdownMenu } from 'radix-ui';
import { Check, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { getLang, setLang, useT } from '../i18n';
import { type Theme, getTheme, setTheme } from '../theme';
import { IconButton } from './ui';

const item =
  'flex cursor-default items-center justify-between gap-6 rounded-md px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-zinc-100 dark:data-[highlighted]:bg-zinc-800';

export function Preferences() {
  const t = useT();
  const [theme, setThemeState] = useState<Theme>(getTheme());
  const lang = getLang();
  const pickTheme = (v: Theme) => {
    setTheme(v);
    setThemeState(v);
  };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <IconButton label={`${t.language} / ${t.theme}`}>
          <Settings2 size={17} />
        </IconButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-44 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
        >
          <DropdownMenu.Label className="px-2 py-1 text-xs font-medium text-zinc-500">{t.language}</DropdownMenu.Label>
          {(['vi', 'en'] as const).map((l) => (
            <DropdownMenu.Item key={l} className={item} onSelect={() => setLang(l)}>
              {l === 'vi' ? 'Tiếng Việt' : 'English'}
              {lang === l && <Check size={14} />}
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-zinc-200 dark:bg-zinc-800" />
          <DropdownMenu.Label className="px-2 py-1 text-xs font-medium text-zinc-500">{t.theme}</DropdownMenu.Label>
          {(
            [
              ['light', t.themeLight],
              ['dark', t.themeDark],
              ['system', t.themeSystem],
            ] as const
          ).map(([v, label]) => (
            <DropdownMenu.Item key={v} className={item} onSelect={() => pickTheme(v)}>
              {label}
              {theme === v && <Check size={14} />}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
