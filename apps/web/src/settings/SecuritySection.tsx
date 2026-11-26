import { WrongPasswordError, getSettings } from '@my-password/core';
import { type FormEvent, useState } from 'react';
import { Alert, Button, Checkbox, Field, PasswordInput, inputClass } from '../components/ui';
import { useT } from '../i18n';
import { MIN_MASTER_LENGTH, StrengthMeter } from '../screens/Setup';
import { useSession } from '../session';

const LOCK_CHOICES = [1, 5, 15, 30, 60, 240];

export function SecuritySection() {
  const t = useT();
  const s = useSession();
  const current = s.store ? getSettings(s.store.items()).data.autoLockMinutes : 15;
  const [lock, setLock] = useState(current);
  const [lockSaved, setLockSaved] = useState(false);
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [rotate, setRotate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ recoveryKey: string | null } | null>(null);
  const tooShort = newPw.length < MIN_MASTER_LENGTH;
  const mismatch = newPw !== confirm;

  async function change(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    setDone(null);
    setError(null);
    if (tooShort || mismatch || !oldPw) return;
    setBusy(true);
    try {
      const recoveryKey = await s.changePassword(oldPw, newPw, rotate);
      setDone({ recoveryKey });
      setOldPw('');
      setNewPw('');
      setConfirm('');
      setTouched(false);
    } catch (err) {
      setError(err instanceof WrongPasswordError ? t.wrongCurrentPassword : err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-6">
      <h2 className="text-base font-semibold">{t.securityTitle}</h2>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="autolock" className="text-sm text-zinc-700 dark:text-zinc-300">
          {t.autoLock}
        </label>
        <select
          id="autolock"
          className={`${inputClass} w-auto`}
          value={lock}
          onChange={async (e) => {
            const v = Number(e.target.value);
            setLock(v);
            setLockSaved(false);
            await s.setAutoLock(v);
            setLockSaved(true);
          }}
        >
          {LOCK_CHOICES.map((m) => (
            <option key={m} value={m}>
              {t.minutes(m)}
            </option>
          ))}
        </select>
        {lockSaved && <span className="text-sm text-emerald-600">{t.autoLockSaved}</span>}
      </div>

      <form onSubmit={change} className="space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800" noValidate>
        <h3 className="text-sm font-semibold">{t.changePasswordTitle}</h3>
        <Field label={t.currentPassword}>
          {(id) => <PasswordInput id={id} autoComplete="off" value={oldPw} onChange={(e) => setOldPw(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
        </Field>
        <Field label={t.newMasterPassword} error={touched && tooShort ? t.passwordTooShort : null} hint={<StrengthMeter password={newPw} />}>
          {(id) => <PasswordInput id={id} autoComplete="off" value={newPw} onChange={(e) => setNewPw(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
        </Field>
        <Field label={t.newPasswordConfirm} error={touched && !tooShort && mismatch ? t.passwordMismatch : null}>
          {(id) => <PasswordInput id={id} autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
        </Field>
        <Checkbox checked={rotate} onChange={setRotate}>
          {t.rotateRecovery}
        </Checkbox>
        {error && <Alert>{error}</Alert>}
        {done && (
          <Alert tone="info">
            <p>{t.passwordChanged}</p>
            {done.recoveryKey && (
              <div className="mt-2">
                <p>{t.newRecoveryKey}</p>
                <p data-testid="new-recovery-key" className="mt-1 font-mono break-words select-all">
                  {done.recoveryKey}
                </p>
              </div>
            )}
          </Alert>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? t.changingPassword : t.changePassword}
        </Button>
      </form>
    </section>
  );
}
