import { registrableDomain } from '@my-password/core';
import { Button, DetailHeader, DetailShell, FieldGroup, FieldRow, IconButton, ItemAvatar, PasswordText } from '@my-password/ui';
import { ChevronLeft, Eye, EyeOff, MousePointerClick, Pencil, TriangleAlert } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { type ItemSummary, rpc } from '../shared/messages';
import { Shell } from './App';
import type { Copier } from './Vault';

/** One login inside the popup: every field is a row that copies on click, as in the web vault. */
export function ItemDetail({
  item,
  fills,
  copy,
  onBack,
  onFill,
  onEdit,
  onUsed,
  onError,
}: {
  item: ItemSummary;
  fills: boolean;
  copy: Copier;
  onBack: () => void;
  onFill: () => void;
  onEdit: () => void;
  onUsed: () => void;
  onError: (e: unknown) => void;
}) {
  const [password, setPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const domain = registrableDomain(item.url) ?? '';
  // Keys work at once (Esc, ←), without parking a focus ring on the first button.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);

  const reveal = async () => (await rpc<{ password: string }>({ type: 'reveal', id: item.id })).password;
  const did = async (field: string, what: string, text: () => Promise<string> | string, secret: boolean) => {
    try {
      await copy(what, await text(), secret);
      setCopied(field);
      setTimeout(() => setCopied((c) => (c === field ? null : c)), 1600);
      if (secret) onUsed();
    } catch (e) {
      onError(e);
    }
  };
  const toggle = async () => {
    try {
      setPassword(password === null ? await reveal() : null);
    } catch (e) {
      onError(e);
    }
  };
  const status = (field: string) => (copied === field ? t.copied : undefined);
  const onKeyDown = (e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLInputElement;
    if (e.key === 'Escape' || (!typing && (e.key === 'ArrowLeft' || e.key === 'Backspace'))) {
      e.preventDefault(); // back to the list instead of closing the popup
      onBack();
    }
  };

  return (
    <div ref={root} tabIndex={-1} className="outline-none" onKeyDown={onKeyDown}>
      <Shell bare>
        <DetailShell
          className="mp-rise min-h-0 flex-1 bg-surface"
          bodyClassName="!space-y-3 !px-3 !py-3"
          header={
            <DetailHeader
              leading={
                <IconButton label={t.back} className="-ml-1" onClick={onBack}>
                  <ChevronLeft size={18} />
                </IconButton>
              }
              icon={<ItemAvatar name={item.name || '?'} seed={domain || item.name} size={36} />}
              title={item.name}
              subtitle={domain || undefined}
              actions={
                <IconButton label={t.editLogin} onClick={onEdit}>
                  <Pencil size={15} />
                </IconButton>
              }
            />
          }
        >
          {fills && (
            <Button className="w-full" onClick={onFill}>
              <MousePointerClick size={15} /> {t.fillPage}
            </Button>
          )}
          {item.insecure && (
            <p className="flex items-start gap-2 rounded-control border border-warning-border bg-warning-soft px-2.5 py-2 text-ui text-warning-text">
              <TriangleAlert size={15} className="mt-0.5 shrink-0" />
              {t.errors.insecure_page}
            </p>
          )}
          <FieldGroup>
            {item.username && (
              <FieldRow label={t.username} onActivate={() => void did('username', t.username, () => item.username, false)} activateLabel={`${t.copyUsername}: ${item.name}`} hint={t.copy} status={status('username')}>
                <span className="break-all">{item.username}</span>
              </FieldRow>
            )}
            <FieldRow
              label={t.password}
              onActivate={() => void did('password', t.password, reveal, true)}
              activateLabel={`${t.copyPassword}: ${item.name}`}
              hint={t.copy}
              status={status('password')}
              actions={
                <IconButton label={password === null ? t.showPassword : t.hidePassword} onClick={() => void toggle()}>
                  {password === null ? <Eye size={16} /> : <EyeOff size={16} />}
                </IconButton>
              }
            >
              {password === null ? <span className="font-mono tracking-widest text-fg-muted">••••••••••</span> : <PasswordText value={password} />}
            </FieldRow>
            {item.hasTotp && (
              <FieldRow
                label={t.totpCode}
                onActivate={() => void did('totp', t.totpCode, async () => (await rpc<{ code: string }>({ type: 'totp', id: item.id })).code, true)}
                activateLabel={`${t.copyTotp}: ${item.name}`}
                hint={t.copy}
                status={status('totp')}
              >
                <span className="font-mono tracking-widest text-fg-muted">••• •••</span>
              </FieldRow>
            )}
          </FieldGroup>
          {item.url && (
            <FieldGroup>
              <FieldRow label={t.url} onActivate={() => void chrome.tabs.create({ url: item.url })} activateLabel={`${t.openSite}: ${item.url}`} hint={t.openSite}>
                <span className="break-all text-accent-text">{item.url.replace(/^https?:\/\//, '')}</span>
              </FieldRow>
            </FieldGroup>
          )}
        </DetailShell>
      </Shell>
    </div>
  );
}
