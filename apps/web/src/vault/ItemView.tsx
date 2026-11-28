import { type CardData, type CustomField, type HealthCheckId, type LoginData, type NoteData, PROFILE_FIELDS, type ProfileData, cardExpired, expiryText, fieldsOf, formatCardNumber, isArchived, luhnValid, parseTotp, tagsOf, totpCode, totpRemaining } from '@my-password/core';
import { ALargeSmall, Archive, ArchiveRestore, ArrowLeft, Check, ChevronRight, CopyPlus, Ellipsis, ExternalLink, Eye, EyeOff, Pencil, RotateCcw, ShieldAlert, Star, Tag, Trash2 } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Button, DetailHeader, DetailShell, FieldGroup, FieldRow, IconButton, Menu, MenuItem, MenuSeparator, PasswordText, StrengthBar, Tooltip, cx, useConfirm } from '../components/ui';
import { useCopy } from '../copy';
import { useT } from '../i18n';
import { EntryIcon } from './EntryIcon';
import { LargeType } from './LargeType';
import { type ListItem, kindOf } from './kinds';
import { shortcutKeys } from './shortcuts';

type Category = { id: string; name: string };

/**
 * A labelled value that is copied by clicking anywhere on its row. The row's button says
 * "Copied" only after the clipboard write worked.
 */
export function CopyField({ label, value, copyLabel, secret, mono, children, actions, below }: {
  label: ReactNode;
  value: string;
  /** Accessible name of the row button; default "Copy". */
  copyLabel?: string;
  /** Clear the clipboard after 30 s and say so. */
  secret?: boolean;
  mono?: boolean;
  /** How the value is displayed, when not as plain text. */
  children?: ReactNode;
  actions?: ReactNode;
  below?: ReactNode;
}) {
  const t = useT();
  const copy = useCopy();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(id);
  }, [copied]);
  if (!value) return null;
  return (
    <FieldRow
      label={label}
      activateLabel={copied ? t.copied : (copyLabel ?? t.copy)}
      onActivate={() => void copy(value, { secret }).then(setCopied)}
      hint={t.copy}
      status={
        copied ? (
          <span className="flex items-center gap-1">
            <Check size={13} aria-hidden="true" /> {t.copied}
          </span>
        ) : undefined
      }
      actions={actions}
      below={below}
    >
      {children ?? <span className={cx('block truncate', mono && 'font-mono')}>{value}</span>}
    </FieldRow>
  );
}

/** zxcvbn's 0–4 score, loaded lazily (its dictionaries are large). */
function useScore(password: string): number | null {
  const [score, setScore] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    setScore(null);
    void import('../strength').then(({ passwordScore }) => live && setScore(passwordScore(password)));
    return () => {
      live = false;
    };
  }, [password]);
  return score;
}

function Strength({ password }: { password: string }) {
  const t = useT();
  const score = useScore(password);
  if (score === null) return null;
  return <StrengthBar score={score} label={`${t.passwordStrength}: ${t.strength[score]}`} />;
}

/** A password row: hidden until revealed, copy on click, large type, and (for the current one) its strength. */
export function PasswordField({ label, value, current = true }: { label: ReactNode; value: string; current?: boolean }) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const [large, setLarge] = useState(false);
  if (!value) return null;
  return (
    <>
      <CopyField
        label={label}
        value={value}
        secret
        copyLabel={t.copyPassword}
        below={current ? <Strength password={value} /> : undefined}
        actions={
          <>
            <IconButton label={shown ? t.hide : t.show} onClick={() => setShown((s) => !s)}>
              {shown ? <EyeOff size={15} /> : <Eye size={15} />}
            </IconButton>
            {current && (
              <IconButton label={t.largeType} onClick={() => setLarge(true)}>
                <ALargeSmall size={17} />
              </IconButton>
            )}
          </>
        }
      >
        <span data-testid="password-value" className="block min-h-5">
          {shown ? <PasswordText value={value} /> : <span className="font-mono tracking-wider text-fg-muted">{'•'.repeat(12)}</span>}
        </span>
      </CopyField>
      {current && <LargeType value={value} open={large} onOpenChange={setLarge} />}
    </>
  );
}

/** A secret other than the login password (CVV, card number, hidden custom field): masked until revealed, copied with auto-clear. */
export function SecretField({ label, value, copyLabel, masked, shown: display, testId }: { label: ReactNode; value: string; copyLabel: string; /** What to show while hidden. */ masked?: string; /** How to show the revealed value (default: as is). */ shown?: string; testId?: string }) {
  const t = useT();
  const [shown, setShown] = useState(false);
  if (!value) return null;
  return (
    <CopyField
      label={label}
      value={value}
      secret
      copyLabel={copyLabel}
      actions={
        <IconButton label={shown ? t.hide : t.show} onClick={() => setShown((s) => !s)}>
          {shown ? <EyeOff size={15} /> : <Eye size={15} />}
        </IconButton>
      }
    >
      <span data-testid={testId} className="block min-h-5 font-mono">
        {shown ? <span className="break-all">{display ?? value}</span> : <span className="tracking-wider text-fg-muted">{masked ?? '•'.repeat(8)}</span>}
      </span>
    </CopyField>
  );
}

/** Live 2FA code with a countdown; click the row to copy the code. */
export function TotpField({ secret }: { secret: string }) {
  const t = useT();
  // The code belongs to the key it was made from: a stale code is never shown for a new key.
  const [state, setState] = useState<{ secret: string; code: string; left: number; period: number } | null>(null);
  const params = useMemo(() => {
    try {
      return parseTotp(secret);
    } catch {
      return null;
    }
  }, [secret]);
  useEffect(() => {
    if (!params) return;
    let live = true;
    const tick = async () => {
      const now = Date.now();
      const code = await totpCode(params, now);
      if (live) setState({ secret, code, left: totpRemaining(params, now), period: params.period });
    };
    void tick();
    const id = setInterval(tick, 1000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [params, secret]);
  if (!params) {
    return (
      <FieldRow label={t.totpCode}>
        <span className="text-danger-text">{t.totpInvalid}</span>
      </FieldRow>
    );
  }
  if (!state || state.secret !== secret) return null;
  return (
    <CopyField
      label={t.totpCode}
      value={state.code}
      copyLabel={t.copyTotp}
      actions={
        <span className="flex items-center gap-1.5 px-1.5 text-xs text-fg-subtle tabular-nums" aria-label={`${state.left}s`}>
          <svg viewBox="0 0 20 20" className="size-5 -rotate-90" aria-hidden="true">
            <circle cx="10" cy="10" r="8" fill="none" strokeWidth="2.5" className="stroke-border" />
            <circle cx="10" cy="10" r="8" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${(state.left / state.period) * 50.3} 50.3`} className={state.left <= 5 ? 'stroke-danger' : 'stroke-accent'} />
          </svg>
          <span className="w-4 text-right">{state.left}</span>
        </span>
      }
    >
      <span data-testid="totp-code" className="font-mono text-lg tracking-widest text-fg tabular-nums">
        {state.code.replace(/^(\d{3,4})(\d{3,4})$/, '$1 $2')}
      </span>
    </CopyField>
  );
}

function PasswordHistory({ history }: { history: NonNullable<LoginData['history']> }) {
  const t = useT();
  return (
    <details className="group overflow-hidden rounded-card border bg-surface-raised shadow-raised">
      <summary className="focus-ring flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium select-none [&::-webkit-details-marker]:hidden">
        <ChevronRight size={15} aria-hidden="true" className="text-fg-subtle transition-transform group-open:rotate-90" />
        {t.passwordHistory(history.length)}
      </summary>
      <div className="divide-y border-t">
        {history.map((h, i) => (
          <PasswordField key={i} label={`${t.changedAt}: ${t.dateTime(h.changedAt)}`} value={h.password} current={false} />
        ))}
      </div>
    </details>
  );
}

function LoginFields({ d, itemId }: { d: LoginData; itemId: string }) {
  const t = useT();
  return (
    <>
      {(d.username || d.password || d.totp) && (
        <FieldGroup>
          <CopyField label={t.username} value={d.username} copyLabel={t.copyUsername} />
          <PasswordField label={t.password} value={d.password} />
          {d.totp && <TotpField key={itemId} secret={d.totp} />}
        </FieldGroup>
      )}
      {d.urls.length > 0 && (
        <FieldGroup>
          {d.urls.map((u, i) => (
            <CopyField
              key={i}
              label={`${t.urls} · ${u.match === 'host' ? t.matchHost : t.matchDomain}`}
              value={u.url}
              copyLabel={`${t.copy}: ${u.url}`}
              actions={
                /^https?:\/\//i.test(u.url) ? (
                  <Tooltip label={t.open}>
                    <a href={u.url} target="_blank" rel="noopener noreferrer" aria-label={t.open} className="focus-ring inline-flex size-8 items-center justify-center rounded-control text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg">
                      <ExternalLink size={15} />
                    </a>
                  </Tooltip>
                ) : undefined
              }
            />
          ))}
        </FieldGroup>
      )}
      {d.notes && (
        <FieldGroup>
          <CopyField label={t.notes} value={d.notes} copyLabel={`${t.copy}: ${t.notes}`}>
            <span className="block break-words whitespace-pre-wrap">{d.notes}</span>
          </CopyField>
        </FieldGroup>
      )}
      {!!d.history?.length && <PasswordHistory history={d.history} />}
      {d.passwordUpdatedAt && (
        <p className="px-1 text-xs text-fg-subtle">
          {t.passwordUpdated}: {t.dateTime(d.passwordUpdatedAt)}
        </p>
      )}
    </>
  );
}

function NoteFields({ d }: { d: NoteData }) {
  const t = useT();
  if (!d.notes) return null;
  return (
    <FieldGroup>
      <CopyField label={t.noteBody} value={d.notes} copyLabel={t.copyNote}>
        <span data-testid="note-body" className="block font-mono text-ui leading-relaxed break-words whitespace-pre-wrap">
          {d.notes}
        </span>
      </CopyField>
    </FieldGroup>
  );
}

function ProfileFields({ d }: { d: ProfileData }) {
  const t = useT();
  const filled = PROFILE_FIELDS.filter((f) => d[f]);
  if (filled.length === 0) return null;
  return (
    <FieldGroup>
      {filled.map((f) => (
        <CopyField key={f} label={t.profileFields[f]} value={d[f]} copyLabel={`${t.copy} ${t.profileFields[f]}`} />
      ))}
    </FieldGroup>
  );
}

function CardFields({ d }: { d: CardData }) {
  const t = useT();
  const expiry = expiryText(d, true);
  const expired = cardExpired(d);
  return (
    <>
      {(d.cardholder || d.number || expiry || d.cvv) && (
        <FieldGroup>
          <CopyField label={t.cardholder} value={d.cardholder} copyLabel={`${t.copy} ${t.cardholder}`} />
          <SecretField label={t.cardNumber} value={d.number} copyLabel={t.copyCardNumber} masked={`•••• •••• •••• ${d.number.slice(-4)}`} shown={formatCardNumber(d.number)} testId="card-number" />
          <CopyField label={t.cardExpiry} value={expiry} copyLabel={`${t.copy} ${t.cardExpiry}`} mono actions={expired ? <Badge tone="danger" className="mr-1.5">{t.cardExpired}</Badge> : undefined} />
          <SecretField label={t.cardCvv} value={d.cvv} copyLabel={t.copyCvv} masked="•••" testId="card-cvv" />
        </FieldGroup>
      )}
      {d.number && !luhnValid(d.number) && <Alert tone="warning">{t.cardNumberSuspect}</Alert>}
      {d.notes && (
        <FieldGroup>
          <CopyField label={t.notes} value={d.notes} copyLabel={`${t.copy}: ${t.notes}`}>
            <span className="block break-words whitespace-pre-wrap">{d.notes}</span>
          </CopyField>
        </FieldGroup>
      )}
    </>
  );
}

/** The person's own fields, for any kind. A link opens only when it is http(s). */
function CustomFields({ fields }: { fields: CustomField[] }) {
  const t = useT();
  const shown = fields.filter((f) => f.value);
  if (shown.length === 0) return null;
  return (
    <FieldGroup title={t.customFields}>
      {shown.map((f, i) =>
        f.type === 'hidden' ? (
          <SecretField key={i} label={f.label || t.fieldValue} value={f.value} copyLabel={`${t.copy}: ${f.label}`} testId="custom-hidden" />
        ) : (
          <CopyField
            key={i}
            label={f.label || t.fieldValue}
            value={f.value}
            copyLabel={`${t.copy}: ${f.label}`}
            actions={
              f.type === 'url' && /^https?:\/\//i.test(f.value) ? (
                <Tooltip label={t.openLink}>
                  <a href={f.value} target="_blank" rel="noopener noreferrer" aria-label={t.openLink} className="focus-ring inline-flex size-8 items-center justify-center rounded-control text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg">
                    <ExternalLink size={15} />
                  </a>
                </Tooltip>
              ) : undefined
            }
          >
            <span className="block break-words whitespace-pre-wrap">{f.value}</span>
          </CopyField>
        ),
      )}
    </FieldGroup>
  );
}

function Tags({ tags, onOpen }: { tags: string[]; onOpen?: (tag: string) => void }) {
  const t = useT();
  if (tags.length === 0) return null;
  return (
    <div role="group" aria-label={t.tags} className="flex flex-wrap items-center gap-1.5 px-1">
      <Tag size={14} aria-hidden="true" className="text-fg-subtle" />
      {tags.map((tag) => (
        <button key={tag} type="button" onClick={() => onOpen?.(tag)} className="focus-ring inline-flex h-6 max-w-full items-center rounded-full bg-accent-soft px-2.5 text-xs font-medium text-accent-text transition-colors hover:bg-accent/20">
          <span className="truncate">{tag}</span>
        </button>
      ))}
    </div>
  );
}

/** Health warnings about the open login, right where it is read: what is wrong, and a way to stop being told. */
export function HealthNotices({ checks, breachCount, onIgnore }: { checks: HealthCheckId[]; breachCount: number; onIgnore: (check: HealthCheckId) => void }) {
  const t = useT();
  if (checks.length === 0) return null;
  return (
    <ul data-testid="health-notices" aria-label={t.health} className="space-y-2">
      {checks.map((c) => {
        const serious = c === 'breached';
        return (
          <li key={c} className={cx('flex items-start gap-2.5 rounded-control border py-2 pr-1.5 pl-3 text-sm', serious ? 'border-danger-border bg-danger-soft text-danger-text' : 'border-warning-border bg-warning-soft text-warning-text')}>
            <ShieldAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1 py-px">{c === 'breached' ? t.healthItemWarning.breached(breachCount) : t.healthItemWarning[c]}</span>
            <Button variant="ghost" size="sm" className="-my-0.5 shrink-0" aria-label={`${t.healthIgnore}: ${t.healthNoticeNames[c]}`} onClick={() => onIgnore(c)}>
              {t.healthIgnore}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The detail pane for an item of any kind: a fixed header with the item's actions over cards
 * of click-to-copy fields. Each kind only supplies its fields; add a kind by adding a case below.
 */
export function ItemView({ item, categories, notices, onBack, onEdit, onTrash, onRestore, onPurge, onToggleFavorite, onDuplicate, onArchive, onOpenTag }: {
  item: ListItem;
  categories: Category[];
  onBack: () => void;
  onEdit: () => void;
  onTrash: (id: string) => void;
  onRestore: (id: string) => void;
  onPurge: (id: string) => void;
  onToggleFavorite: () => void;
  /** Warnings about this item (health), shown above its fields. */
  notices?: ReactNode;
  onDuplicate?: () => void;
  /** Archives or unarchives, depending on `archived`. */
  onArchive?: (archived: boolean) => void;
  onOpenTag?: (tag: string) => void;
}) {
  const t = useT();
  const { confirm, dialog } = useConfirm({ cancelLabel: t.cancel });
  const d = item.data;
  const def = kindOf(d);
  const inTrash = !!item.deletedAt;
  const archived = isArchived(d);
  const category = categories.find((c) => c.id === d.categoryId)?.name ?? t.uncategorized;
  const favorite = 'favorite' in d && d.favorite === true;

  const actions = inTrash ? (
    <>
      <Button variant="secondary" size="sm" onClick={() => onRestore(item.id)}>
        <RotateCcw size={14} /> {t.restore}
      </Button>
      <Button variant="danger" size="sm" aria-label={t.deleteForever} onClick={async () => (await confirm({ title: t.deleteForeverConfirm, confirmLabel: t.deleteForever, tone: 'danger' })) && onPurge(item.id)}>
        <Trash2 size={14} /> <span className="hidden sm:inline">{t.deleteForever}</span>
      </Button>
    </>
  ) : (
    <>
      {def.canFavorite && (
        <IconButton label={t.favorite} aria-pressed={favorite} onClick={onToggleFavorite}>
          <Star size={16} className={favorite ? 'fill-accent text-accent' : undefined} />
        </IconButton>
      )}
      <Tooltip label={t.edit} shortcut={shortcutKeys('edit')}>
        <Button variant="secondary" size="sm" onClick={onEdit}>
          <Pencil size={14} /> {t.edit}
        </Button>
      </Tooltip>
      <Menu
        trigger={
          <IconButton label={t.itemMenu}>
            <Ellipsis size={17} />
          </IconButton>
        }
      >
        {onDuplicate && (
          <MenuItem icon={<CopyPlus size={15} />} onSelect={onDuplicate}>
            {t.duplicate}
          </MenuItem>
        )}
        {onArchive && (
          <MenuItem icon={archived ? <ArchiveRestore size={15} /> : <Archive size={15} />} onSelect={() => onArchive(!archived)}>
            {archived ? t.unarchive : t.archive}
          </MenuItem>
        )}
        {(onDuplicate || onArchive) && <MenuSeparator />}
        <MenuItem icon={<Trash2 size={15} />} tone="danger" onSelect={() => onTrash(item.id)}>
          {t.moveToTrash}
        </MenuItem>
      </Menu>
    </>
  );

  return (
    <DetailShell
      header={
        <DetailHeader
          leading={
            <IconButton label={t.back2} className="-ml-1 md:hidden" onClick={onBack}>
              <ArrowLeft size={18} />
            </IconButton>
          }
          icon={<EntryIcon data={d} size={36} />}
          title={d.name || def.untitled(t)}
          subtitle={`${t.kindNames[def.kind]} · ${category}`}
          actions={actions}
        />
      }
    >
      {inTrash && <Alert tone="warning">{t.inTrashNotice}</Alert>}
      {!inTrash && archived && <Alert tone="info">{t.archivedNotice}</Alert>}
      {!inTrash && notices}
      {d.kind === 'login' ? <LoginFields d={d} itemId={item.id} /> : d.kind === 'note' ? <NoteFields d={d} /> : d.kind === 'card' ? <CardFields d={d} /> : <ProfileFields d={d} />}
      <CustomFields fields={fieldsOf(d)} />
      <Tags tags={tagsOf(d)} onOpen={inTrash ? undefined : onOpenTag} />
      {dialog}
    </DetailShell>
  );
}
