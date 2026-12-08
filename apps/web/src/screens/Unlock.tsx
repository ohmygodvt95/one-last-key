import { WrongPasswordError } from '@my-password/core';
import { type FormEvent, useRef, useState } from 'react';
import { AuthLayout } from '../components/AuthLayout';
import { Alert, Button, Field, Input, ItemAvatar, PasswordInput, Spinner } from '../components/ui';
import { friendlyError } from '../errors';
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

  const [shaking, setShaking] = useState(false);
  const pwRef = useRef<HTMLInputElement>(null);

  async function run(fn: () => Promise<void>, wrongMsg: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      const wrong = err instanceof WrongPasswordError;
      setError(wrong ? wrongMsg : friendlyError(t, err));
      setBusy(false);
      if (wrong) {
        // Say "no" the way a lock does, and leave the field ready for another try.
        setShaking(true);
        requestAnimationFrame(() => pwRef.current?.select());
      }
    }
  }

  const email = s.account?.email ?? '';
  const who = email ? (
    <>
      <ItemAvatar name={email} size={56} className="!rounded-full" />
      <p className="mt-3 max-w-full truncate text-sm text-fg-muted">{email}</p>
    </>
  ) : undefined;
  const footer = (
    <button className="focus-ring rounded underline underline-offset-2 hover:text-fg" onClick={() => s.signOut()}>
      {t.signOut}
    </button>
  );
  const busyLabel = (
    <>
      <Spinner size={15} /> {t.unlocking}
    </>
  );

  if (mode === 'recover') {
    const tooShort = newPw.length < MIN_MASTER_LENGTH;
    return (
      <AuthLayout title={t.recoverTitle} footer={footer} shaking={shaking} onShakeEnd={() => setShaking(false)}>
        <p className="mb-4 text-sm text-fg-muted">{t.deviceRecoveryHint}</p>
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
            {busy ? busyLabel : t.recover}
          </Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => (setMode('unlock'), setError(null))}>
            {t.back}
          </Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t.unlockTitle} lead={t.sloganRemember} footer={footer} top={who} shaking={shaking} onShakeEnd={() => setShaking(false)}>
      <form
        className="space-y-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void run(() => s.unlock(pw), t.wrongPassword);
        }}
      >
        <Field label={t.masterPassword}>
          {(id) => (
            <PasswordInput ref={pwRef} id={id} autoFocus autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} showLabel={t.show} hideLabel={t.hide} />
          )}
        </Field>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" className="w-full" disabled={busy || !pw}>
          {busy ? busyLabel : t.unlock}
        </Button>
        <button type="button" className="focus-ring w-full rounded text-center text-sm text-accent-text hover:underline" onClick={() => (setMode('recover'), setError(null))}>
          {t.forgotPassword}
        </button>
      </form>
    </AuthLayout>
  );
}
