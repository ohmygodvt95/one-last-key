import { ItemAvatar, Menu, MenuItem, MenuLabel, MenuSeparator, useConfirm } from '@my-password/ui';
import { ChevronDown, ExternalLink, KeyRound, LogOut, RefreshCw } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { t } from '../i18n';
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
      <MenuLabel>{t.lockAfter}</MenuLabel>
      {LOCK_CHOICES.map((m) => (
        <MenuItem key={m} checked={lockMinutes === m} onSelect={() => chooseLock(m)}>
          {t.lockChoices[m]}
        </MenuItem>
      ))}
      <p className="px-2 pt-1 pb-1.5 text-xs text-fg-subtle">{t.lockKeptNote}</p>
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
