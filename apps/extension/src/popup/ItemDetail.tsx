import { registrableDomain } from '@my-password/core';
import { Button, DetailHeader, DetailShell, FieldGroup, FieldRow, IconButton, ItemAvatar, PasswordText, Tooltip } from '@my-password/ui';
import { ChevronLeft, CreditCard, Eye, EyeOff, MousePointerClick, Pencil, TriangleAlert } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { type ItemSummary, rpc } from '../shared/messages';
import { Shell } from './App';
import type { Copier } from './Vault';

/**
 * The login's current 2FA code and the seconds it has left. One request per code: the countdown
 * runs here, and the next code is fetched when it reaches zero. Looking does not count as using.
 */
function useTotp(id: string, enabled: boolean, onError: (e: unknown) => void) {
  const [state, setState] = useState<{ code: string; left: number; period: number } | null>(null);
  const fail = useRef(onError);
  fail.current = onError;
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cur: { code: string; left: number; period: number } | null = null;
    const show = (s: NonNullable<typeof cur>) => {
      cur = s;
      setState(s);
    };
    const next = async () => {
      try {
        const r = await rpc<{ code: string; remaining: number; period?: number }>({ type: 'totp', id, peek: true });
        if (!live) return;
        show({ code: r.code, left: r.remaining, period: r.period ?? 30 });
        timer = setTimeout(tick, 1000);
      } catch (e) {
        if (live) fail.current(e); // e.g. a stored key that is not valid; the row keeps its dots
      }
    };
    const tick = () => {
      if (!live || !cur) return;
      if (cur.left > 1) {
        show({ ...cur, left: cur.left - 1 });
        timer = setTimeout(tick, 1000);
      } else void next(); // rolled over: the service worker has the next code and the exact time left
    };
    void next();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [id, enabled]);
  return state;
}

/** Seconds left as a ring and a number, as in the web vault. Not a live region: it changes every second. */
function Countdown({ left, period }: { left: number; period: number }) {
  return (
    <Tooltip label={t.totpSeconds.replace('{n}', String(left))} side="top" align="end">
      <span data-testid="popup-totp-left" className="flex items-center gap-1.5 px-1.5 text-xs text-fg-subtle tabular-nums">
        <svg viewBox="0 0 20 20" className="size-5 -rotate-90" aria-hidden="true">
          <circle cx="10" cy="10" r="8" fill="none" strokeWidth="2.5" className="stroke-border" />
          <circle cx="10" cy="10" r="8" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${(left / period) * 50.3} 50.3`} className={left <= 5 ? 'stroke-danger' : 'stroke-accent'} />
        </svg>
        <span className="w-4 text-right">{left}</span>
      </span>
    </Tooltip>
  );
}

/** A secret that stays masked until asked for; `load` fetches it from the service worker. */
function useSecret<T>(load: () => Promise<T>, onError: (e: unknown) => void) {
  const [value, setValue] = useState<T | null>(null);
  const toggle = async () => {
    try {
      setValue(value === null ? await load() : null);
    } catch (e) {
      onError(e);
    }
  };
  return { value, toggle };
}

/** A payment card inside the popup. The number and the code are fetched only to copy or to show them. */
export function CardDetail({ item, copy, onBack, onUsed, onError }: { item: ItemSummary; copy: Copier; onBack: () => void; onUsed: () => void; onError: (e: unknown) => void }) {
  const card = item.card!;
  const [copied, setCopied] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);
  const reveal = () => rpc<{ number: string; cvv: string }>({ type: 'revealCard', id: item.id });
  const number = useSecret(async () => (await reveal()).number, onError);
  const cvv = useSecret(async () => (await reveal()).cvv, onError);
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
  const status = (field: string) => (copied === field ? t.copied : undefined);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'ArrowLeft' || e.key === 'Backspace') {
      e.preventDefault();
      onBack();
    }
  };
  const spaced = (n: string) => n.replace(/(.{4})(?=.)/g, '$1 ');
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
              icon={
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-sunken text-fg-muted ring-1 ring-border ring-inset">
                  <CreditCard size={18} />
                </span>
              }
              title={item.name || t.card}
              subtitle={card.brand ? `${t.card} · ${card.brand}` : t.card}
            />
          }
        >
          <FieldGroup>
            {card.cardholder && (
              <FieldRow label={t.cardholder} onActivate={() => void did('holder', t.cardholder, () => card.cardholder, false)} activateLabel={`${t.copyCardholder}: ${item.name}`} hint={t.copy} status={status('holder')}>
                <span className="break-words">{card.cardholder}</span>
              </FieldRow>
            )}
            {card.last4 && (
              <FieldRow
                label={t.cardNumber}
                onActivate={() => void did('number', t.cardNumber, async () => (await reveal()).number, true)}
                activateLabel={`${t.copyCardNumber}: ${item.name}`}
                hint={t.copy}
                status={status('number')}
                actions={
                  <IconButton label={number.value === null ? t.showCardNumber : t.hideCardNumber} onClick={() => void number.toggle()}>
                    {number.value === null ? <Eye size={16} /> : <EyeOff size={16} />}
                  </IconButton>
                }
              >
                <span data-testid="popup-card-number" className="font-mono tabular-nums">
                  {number.value === null ? <span className="text-fg-muted">•••• •••• •••• {card.last4}</span> : spaced(number.value)}
                </span>
              </FieldRow>
            )}
            {card.expiry && (
              <FieldRow label={t.cardExpiry} onActivate={() => void did('expiry', t.cardExpiry, () => card.expiry, false)} activateLabel={`${t.copyCardExpiry}: ${item.name}`} hint={t.copy} status={status('expiry')}>
                <span className="font-mono tabular-nums">{card.expiry}</span>
              </FieldRow>
            )}
            {card.hasCvv && (
              <FieldRow
                label={t.cardCvv}
                onActivate={() => void did('cvv', t.cardCvv, async () => (await reveal()).cvv, true)}
                activateLabel={`${t.copyCvv}: ${item.name}`}
                hint={t.copy}
                status={status('cvv')}
                actions={
                  <IconButton label={cvv.value === null ? t.showCvv : t.hideCvv} onClick={() => void cvv.toggle()}>
                    {cvv.value === null ? <Eye size={16} /> : <EyeOff size={16} />}
                  </IconButton>
                }
              >
                <span data-testid="popup-card-cvv" className="font-mono tabular-nums">
                  {cvv.value === null ? <span className="tracking-widest text-fg-muted">•••</span> : cvv.value}
                </span>
              </FieldRow>
            )}
          </FieldGroup>
        </DetailShell>
      </Shell>
    </div>
  );
}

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
  const totp = useTotp(item.id, item.hasTotp, onError);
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
                actions={totp ? <Countdown left={totp.left} period={totp.period} /> : undefined}
              >
                {totp ? (
                  <span data-testid="popup-totp" className="font-mono text-md tracking-widest tabular-nums">
                    {totp.code.replace(/^(\d{3,4})(\d{3,4})$/, '$1 $2')}
                  </span>
                ) : (
                  <span className="font-mono tracking-widest text-fg-muted">••• •••</span>
                )}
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
