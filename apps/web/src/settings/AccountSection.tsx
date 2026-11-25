import { WrongPasswordError } from '@my-password/core';
import { type FormEvent, useState } from 'react';
import { Alert, Button, Field, Input, PasswordInput } from '../components/ui';
import { useT } from '../i18n';
import { useSession } from '../session';

export function AccountSection() {
  const t = useT();
  const s = useSession();
  const email = s.account?.email ?? '';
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
      setError(err instanceof WrongPasswordError ? t.wrongPassword : err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <h2 className="text-base font-semibold">{t.accountTitle}</h2>
      <form onSubmit={submit} className="space-y-3 rounded-lg border border-red-200 p-4 dark:border-red-900/60">
        <h3 className="text-sm font-semibold text-red-700 dark:text-red-400">{t.deleteAccountTitle}</h3>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.deleteAccountBody}</p>
        <Field label={t.masterPassword}>
          {(id) => <PasswordInput id={id} autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
        </Field>
        <Field label={t.typeEmailToConfirm(email)}>{(id) => <Input id={id} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />}</Field>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" variant="danger" disabled={busy || !pw || typed.trim().toLowerCase() !== email.toLowerCase()}>
          {busy ? t.deleting : t.deleteAccountButton}
        </Button>
      </form>
    </section>
  );
}
