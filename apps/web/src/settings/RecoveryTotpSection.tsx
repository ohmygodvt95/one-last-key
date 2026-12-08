import { WrongPasswordError } from '@my-password/core';
import { type FormEvent, useState } from 'react';
import { Alert, Button, Field, Input, PasswordInput } from '../components/ui';
import { QrCode } from '../components/QrCode';
import { friendlyError } from '../errors';
import { useT } from '../i18n';
import { useSession } from '../session';

/**
 * The recovery authenticator (docs/superpowers/specs/2026-12-08-device-recovery-totp-design.md):
 * with it on, an extension that still holds the vault key can set a new master password after a
 * code from the app. Turning it on or off needs the master password.
 */
export function RecoveryTotpSection() {
  const t = useT();
  const s = useSession();
  const on = !!s.account?.recoveryTotp;
  const [step, setStep] = useState<'idle' | 'password' | 'scan' | 'off'>('idle');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reset = () => {
    setStep('idle');
    setPassword('');
    setPending(null);
    setCode('');
    setError(null);
  };

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof WrongPasswordError ? t.wrongCurrentPassword : friendlyError(t, err));
    } finally {
      setBusy(false);
    }
  }

  const submitPassword = (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    void run(async () => {
      if (step === 'off') {
        await s.recoveryTotpDisable(password);
        reset();
        setNotice(t.recoveryTotpDisabled);
        return;
      }
      setPending(await s.recoveryTotpStart(password));
      setStep('scan');
    });
  };

  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await s.recoveryTotpConfirm(password, code.replace(/\s+/g, ''));
      reset();
      setNotice(t.recoveryTotpEnabled);
    });
  };

  return (
    <div className="space-y-3 border-t border-border pt-5" data-testid="recovery-totp">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">{t.recoveryTotpTitle}</h3>
        <span className={on ? 'text-sm text-success-text' : 'text-sm text-fg-subtle'}>{on ? t.recoveryTotpOn : t.recoveryTotpOff}</span>
      </div>
      <p className="max-w-2xl text-sm text-fg-muted">{t.recoveryTotpLead}</p>
      <p className="max-w-2xl text-xs text-fg-subtle">{t.recoveryTotpNote}</p>
      {notice && step === 'idle' && <Alert tone="info">{notice}</Alert>}

      {step === 'idle' && (
        <Button type="button" variant="secondary" onClick={() => (setNotice(null), setStep(on ? 'off' : 'password'))}>
          {on ? t.recoveryTotpTurnOff : t.recoveryTotpTurnOn}
        </Button>
      )}

      {(step === 'password' || step === 'off') && (
        <form onSubmit={submitPassword} className="max-w-md space-y-3" noValidate>
          <Field label={t.currentPassword}>
            {(id) => <PasswordInput id={id} autoFocus autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
          </Field>
          {error && <Alert>{error}</Alert>}
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || !password}>
              {step === 'off' ? t.recoveryTotpTurnOff : t.recoveryTotpTurnOn}
            </Button>
            <Button type="button" variant="ghost" onClick={reset}>
              {t.cancel}
            </Button>
          </div>
        </form>
      )}

      {step === 'scan' && pending && (
        <form onSubmit={submitCode} className="max-w-md space-y-3" noValidate>
          <p className="text-sm text-fg-muted">{t.recoveryTotpScan}</p>
          <QrCode value={pending.uri} label={t.recoveryTotpQr} />
          <p className="text-xs text-fg-subtle">
            {t.recoveryTotpSecret}:{' '}
            <span data-testid="recovery-totp-secret" className="font-mono break-all text-fg select-all">
              {pending.secret.match(/.{1,4}/g)!.join(' ')}
            </span>
          </p>
          <Field label={t.recoveryTotpCode}>
            {(id) => (
              <Input id={id} autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="w-40 font-mono tracking-widest" value={code} onChange={(e) => setCode(e.target.value)} />
            )}
          </Field>
          {error && <Alert>{error}</Alert>}
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || code.replace(/\s+/g, '').length !== 6}>
              {t.recoveryTotpConfirm}
            </Button>
            <Button type="button" variant="ghost" onClick={reset}>
              {t.cancel}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
