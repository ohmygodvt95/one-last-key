import { WrongPasswordError } from '@my-password/core';
import { ChevronDown } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { Alert, Button, Field, Input, ItemAvatar, PasswordInput, cx } from '../components/ui';
import { friendlyError } from '../errors';
import { useT } from '../i18n';
import { useSession } from '../session';

export function AccountSection() {
  const t = useT();
  const s = useSession();
  const email = s.account?.email ?? '';
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (typed.trim().toLowerCase() !== email.toLowerCase() || !pw) return;
    setBusy(true);
    setError(null);
    try {
      await s.deleteAccount(pw);
    } catch (err) {
      setError(err instanceof WrongPasswordError ? t.wrongPassword : friendlyError(t, err));
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5">
      <h2 className="text-base font-semibold">{t.accountTitle}</h2>
      <div className="flex items-center gap-3">
        <ItemAvatar name={email || '?'} size={40} className="!rounded-full" />
        <div className="min-w-0 flex-1">
          <div className="text-xs text-fg-subtle">{t.signedInAs}</div>
          <div className="truncate text-sm font-medium">{email}</div>
        </div>
      </div>

      {/* Destructive and rarely needed: closed until asked for. */}
      <div className="overflow-hidden rounded-control border border-danger-border">
        <button
          type="button"
          aria-label={t.deleteAccountTitle}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className="focus-ring flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-danger-soft"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-2xs font-semibold tracking-wider text-fg-subtle uppercase">{t.dangerZone}</span>
            <span className="mt-0.5 block text-sm font-semibold text-danger-text">{t.deleteAccountTitle}</span>
            <span className="block text-xs text-fg-muted">{t.dangerZoneHint}</span>
          </span>
          <ChevronDown size={16} aria-hidden="true" className={cx('shrink-0 text-fg-subtle transition-transform', open && 'rotate-180')} />
        </button>
        {open && (
          <form id={panelId} onSubmit={submit} className="space-y-3 border-t border-danger-border p-4">
            <p className="text-sm text-fg-muted">{t.deleteAccountBody}</p>
            <Field label={t.masterPassword}>
              {(id) => <PasswordInput id={id} autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
            </Field>
            <Field label={t.typeEmailToConfirm(email)}>{(id) => <Input id={id} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />}</Field>
            {error && <Alert>{error}</Alert>}
            <Button type="submit" variant="danger" disabled={busy || !pw || typed.trim().toLowerCase() !== email.toLowerCase()}>
              {busy ? t.deleting : t.deleteAccountButton}
            </Button>
          </form>
        )}
      </div>
    </section>
  );
}
