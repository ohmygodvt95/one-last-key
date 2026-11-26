import { WrongPasswordError } from '@my-password/core';
import { type FormEvent, useState } from 'react';
import { AuthLayout } from '../components/AuthLayout';
import { Alert, Button, Field, Input, PasswordInput } from '../components/ui';
import { useT } from '../i18n';
import { useSession } from '../session';
import { MIN_MASTER_LENGTH, StrengthMeter } from './Setup';

export function UnlockScreen() {
  const t = useT();
  const s = useSession();
  const [mode, setMode] = useState<'unlock' | 'recover'>('unlock');
  const [pw, setPw] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [newPw, setNewPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>, wrongMsg: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof WrongPasswordError ? wrongMsg : err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  const footer = (
    <span className="space-x-3">
      {s.account && <span>{s.account.email}</span>}
      <button className="underline underline-offset-2 hover:text-zinc-800 dark:hover:text-zinc-200" onClick={() => s.signOut()}>
        {t.signOut}
      </button>
    </span>
  );

  if (mode === 'recover') {
    const tooShort = newPw.length < MIN_MASTER_LENGTH;
    return (
      <AuthLayout title={t.recoverTitle} footer={footer}>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (tooShort) return setError(t.passwordTooShort);
            void run(() => s.recover(recoveryKey, newPw), t.wrongRecoveryKey);
          }}
        >
          <Field label={t.recoveryKey}>
            {(id) => (
              <Input id={id} autoFocus spellCheck={false} autoComplete="off" className="font-mono" value={recoveryKey} onChange={(e) => setRecoveryKey(e.target.value)} />
            )}
          </Field>
          <Field label={t.newMasterPassword} hint={<StrengthMeter password={newPw} />}>
            {(id) => (
              <PasswordInput id={id} autoComplete="new-password" value={newPw} onChange={(e) => setNewPw(e.target.value)} showLabel={t.show} hideLabel={t.hide} />
            )}
          </Field>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? t.unlocking : t.recover}
          </Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => (setMode('unlock'), setError(null))}>
            {t.back}
          </Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t.unlockTitle} footer={footer}>
      <form
        className="space-y-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void run(() => s.unlock(pw), t.wrongPassword);
        }}
      >
        <Field label={t.masterPassword}>
          {(id) => (
            <PasswordInput id={id} autoFocus autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} showLabel={t.show} hideLabel={t.hide} />
          )}
        </Field>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" className="w-full" disabled={busy || !pw}>
          {busy ? t.unlocking : t.unlock}
        </Button>
        <button type="button" className="w-full text-center text-sm text-accent-600 hover:underline dark:text-accent-500" onClick={() => (setMode('recover'), setError(null))}>
          {t.forgotPassword}
        </button>
      </form>
    </AuthLayout>
  );
}
