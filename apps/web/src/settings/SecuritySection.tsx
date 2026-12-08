import { WrongPasswordError, breachCheckEnabled, getSettings, saveBreachCheckEnabled } from '@my-password/core';
import { type FormEvent, useState } from 'react';
import { Copy, Printer } from 'lucide-react';
import { Alert, Button, Checkbox, Field, PasswordInput, Select } from '../components/ui';
import { useCopy } from '../copy';
import { friendlyError } from '../errors';
import { useT } from '../i18n';
import { MIN_MASTER_LENGTH, StrengthMeter } from '../screens/Setup';
import { useSession } from '../session';
import { RecoveryTotpSection } from './RecoveryTotpSection';

const LOCK_CHOICES = [1, 5, 15, 30, 60, 240];

export function SecuritySection() {
  const t = useT();
  const s = useSession();
  const copy = useCopy();
  const current = s.store ? getSettings(s.store.items()).data.autoLockMinutes : 15;
  const [lock, setLock] = useState(current);
  const [lockSaved, setLockSaved] = useState(false);
  const [breachAuto, setBreachAuto] = useState(() => (s.store ? breachCheckEnabled(s.store.items()) : true));
  const [breachError, setBreachError] = useState<string | null>(null);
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
      setError(err instanceof WrongPasswordError ? t.wrongCurrentPassword : friendlyError(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-6">
      <h2 className="text-base font-semibold">{t.securityTitle}</h2>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="autolock" className="text-sm text-fg-muted">
          {t.autoLock}
        </label>
        <Select
          id="autolock"
          className="w-36"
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
        </Select>
        {lockSaved && <span className="text-sm text-success-text">{t.autoLockSaved}</span>}
      </div>

      <div className="space-y-1.5 border-t border-border pt-5">
        <Checkbox
          checked={breachAuto}
          onChange={(v) => {
            if (!s.store) return;
            setBreachAuto(v);
            setBreachError(null);
            saveBreachCheckEnabled(s.store, v).catch((err) => {
              setBreachAuto(!v);
              setBreachError(friendlyError(t, err));
            });
          }}
        >
          <span className="font-medium text-fg">{t.breachAuto}</span>
        </Checkbox>
        <p className="max-w-2xl pl-7 text-xs text-fg-subtle">{t.breachAutoHint}</p>
        {breachError && <Alert>{breachError}</Alert>}
      </div>

      <RecoveryTotpSection />

      <form onSubmit={change} className="space-y-3 border-t border-border pt-5" noValidate>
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
              <div className="mt-3">
                <p>{t.newRecoveryKey}</p>
                <p
                  data-testid="new-recovery-key"
                  data-print-title={`${t.appName} · ${t.recoveryKey} · ${s.account?.email ?? ''}`}
                  className="print-area mt-2 rounded-control border border-accent-border bg-surface-raised p-3 text-center font-mono text-sm leading-relaxed tracking-wide break-words text-fg select-all"
                >
                  {done.recoveryKey}
                </p>
                <div className="mt-2 flex gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={() => void copy(done.recoveryKey!)}>
                    <Copy size={14} /> {t.copy}
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
                    <Printer size={14} /> {t.print}
                  </Button>
                </div>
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
