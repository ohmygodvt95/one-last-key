import { ItemAvatar, Menu, MenuItem, MenuSeparator, MenuSub, useConfirm } from '@my-password/ui';
import { ChevronDown, ExternalLink, KeyRound, Languages, LogOut, RefreshCw, Timer } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { type LangPref, lang, langPref, saveLangPref, t } from '../i18n';
import { LANGS, LANG_NAMES } from '../langs';
import { LOCK_CHOICES, type StateInfo, rpc } from '../shared/messages';

/** Asks before signing out: it removes this device's copy of the vault. Render `dialog` somewhere. */
export function useSignOut(onDone: (s: StateInfo) => void, onError: (e: unknown) => void): { signOut: () => Promise<void>; dialog: ReactNode } {
  const { confirm, dialog } = useConfirm({ cancelLabel: t.cancel });
  const signOut = async () => {
    if (!(await confirm({ title: t.signOutTitle, description: t.signOutBody, confirmLabel: t.signOut, tone: 'danger' }))) return;
    try {
      onDone(await rpc<StateInfo>({ type: 'signOut' }));
    } catch (e) {
      onError(e);
    }
  };
  return { signOut, dialog };
}

/**
 * Who is signed in, and what concerns the account rather than the list: sync, the web vault, sign out.
 * The trigger sits where the product name would be, as in the web vault's sidebar.
 */
export function AccountMenu({ state, onSync, onSignOut, onForgot }: { state: StateInfo; onSync?: () => void; onSignOut: () => void; onForgot?: () => void }) {
  const email = state.email || t.account;
  const [lockMinutes, setLockMinutes] = useState(state.lockMinutes);
  useEffect(() => setLockMinutes(state.lockMinutes), [state.lockMinutes]);
  const chooseLock = (minutes: number) => {
    const before = lockMinutes;
    setLockMinutes(minutes);
    rpc({ type: 'setLockMinutes', minutes }).catch(() => setLockMinutes(before));
  };
  const [pref, setPref] = useState<LangPref>('auto');
  useEffect(() => void langPref().then(setPref), []);
  const chooseLang = async (v: LangPref) => {
    await saveLangPref(v);
    location.reload(); // every screen in the new language at once
  };
  return (
    <Menu
      align="start"
      className="w-64"
      trigger={
        <button
          type="button"
          aria-label={`${t.account}: ${email}`}
          className="focus-ring flex h-8 min-w-0 items-center gap-1.5 rounded-control pr-1.5 pl-1 text-left text-ui font-medium text-fg hover:bg-surface-hover data-[state=open]:bg-surface-hover"
        >
          <ItemAvatar name={email} size={22} className="!rounded-full" />
          <span className="min-w-0 truncate">{email}</span>
          <ChevronDown size={14} aria-hidden className="shrink-0 text-fg-subtle" />
        </button>
      }
    >
      <div className="px-2 pt-1.5 pb-2">
        <div className="text-xs text-fg-subtle">{t.signedInAs}</div>
        <div className="truncate text-sm font-medium">{email}</div>
        {state.serverUrl && <div className="mt-0.5 truncate text-xs text-fg-subtle">{state.serverUrl.replace(/^https?:\/\//, '')}</div>}
      </div>
      <MenuSeparator />
      {onSync && (
        <MenuItem icon={<RefreshCw size={15} />} onSelect={onSync}>
          {t.sync}
        </MenuItem>
      )}
      {state.webUrl && (
        <MenuItem icon={<ExternalLink size={15} />} onSelect={() => void chrome.tabs.create({ url: state.webUrl! })}>
          {t.openWebVault}
        </MenuItem>
      )}
      <MenuSeparator />
      <MenuSub inline icon={<Languages size={15} />} label={t.language} value={pref === 'auto' ? t.langAuto : <span lang={lang}>{LANG_NAMES[lang]}</span>}>
        <MenuItem checked={pref === 'auto'} onSelect={() => void chooseLang('auto')}>
          {t.langAuto}
        </MenuItem>
        <MenuSeparator />
        {LANGS.map((l) => (
          <MenuItem key={l} checked={pref === l} onSelect={() => void chooseLang(l)}>
            <span lang={l}>{LANG_NAMES[l]}</span>
          </MenuItem>
        ))}
      </MenuSub>
      <MenuSub inline icon={<Timer size={15} />} label={t.lockAfter} value={t.lockChoices[lockMinutes]}>
        {LOCK_CHOICES.map((m) => (
          <MenuItem key={m} checked={lockMinutes === m} onSelect={() => chooseLock(m)}>
            {t.lockChoices[m]}
          </MenuItem>
        ))}
        <p className="px-2 pt-1 pb-1.5 text-xs text-fg-subtle">{t.lockKeptNote}</p>
      </MenuSub>
      <MenuSeparator />
      {onForgot && (
        <MenuItem icon={<KeyRound size={15} />} onSelect={onForgot}>
          {t.forgotMaster}
        </MenuItem>
      )}
      <MenuItem icon={<LogOut size={15} />} tone="danger" onSelect={onSignOut}>
        {t.signOut}
      </MenuItem>
    </Menu>
  );
}
