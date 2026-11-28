import { Copy, Printer, TriangleAlert } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { AuthLayout } from '../components/AuthLayout';
import { Alert, Button, Checkbox, Field, PasswordInput, cx } from '../components/ui';
import { useT } from '../i18n';
import { useSession } from '../session';

export const MIN_MASTER_LENGTH = 12;

export function StrengthMeter({ password }: { password: string }) {
  const t = useT();
  const [score, setScore] = useState(0);
  useEffect(() => {
    let live = true;
    // The dictionaries are large; load them only when a meter is shown.
    void import('../strength').then(({ passwordScore }) => live && setScore(passwordScore(password)));
    return () => {
      live = false;
    };
  }, [password]);
  if (!password) return null;
  const colors = ['bg-danger', 'bg-warning', 'bg-warning', 'bg-success', 'bg-success'];
  return (
    <div className="flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={cx('h-1.5 flex-1 rounded-full', i <= score ? colors[score] : 'bg-border')} />
        ))}
      </div>
      <span className="w-20 text-right text-xs text-fg-subtle">{t.strength[score]}</span>
    </div>
  );
}

export function SetupScreen() {
  const t = useT();
  const s = useSession();
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);

  const tooShort = pw.length < MIN_MASTER_LENGTH;
  const mismatch = confirm !== pw;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (tooShort || mismatch) return;
    setBusy(true);
    setError(null);
    try {
      setRecoveryKey(await s.setup(pw));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  if (recoveryKey) return <RecoveryKeyScreen recoveryKey={recoveryKey} />;

  return (
    <AuthLayout title={t.setupTitle} footer={s.account && `${t.signedInAs} ${s.account.email}`}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="font-medium">{t.setupLead}</p>
        <p className="text-sm text-fg-muted">{t.setupBody}</p>
        <Field label={t.masterPassword} error={touched && tooShort ? t.passwordTooShort : null} hint={<StrengthMeter password={pw} />}>
          {(id) => (
            <PasswordInput id={id} autoFocus autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} showLabel={t.show} hideLabel={t.hide} />
          )}
        </Field>
        <Field label={t.confirmPassword} error={touched && !tooShort && mismatch ? t.passwordMismatch : null}>
          {(id) => (
            <PasswordInput id={id} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} showLabel={t.show} hideLabel={t.hide} />
          )}
        </Field>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? t.creating : t.createVault}
        </Button>
      </form>
    </AuthLayout>
  );
}

export function RecoveryKeyScreen({ recoveryKey }: { recoveryKey: string }) {
  const t = useT();
  const s = useSession();
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <AuthLayout title={t.recoveryTitle}>
      <div className="space-y-4">
        <p className="text-sm text-fg-muted">{t.recoveryBody}</p>
        <div
          data-testid="recovery-key"
          data-print-title={`${t.appName} · ${t.recoveryKey} · ${s.account?.email ?? ''}`}
          className="print-area rounded-lg border border-border bg-surface-sunken p-4 text-center font-mono text-md leading-relaxed tracking-wide break-words select-all"
        >
          {recoveryKey}
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={async () => {
              await navigator.clipboard.writeText(recoveryKey).catch(() => {});
              setCopied(true);
            }}
          >
            <Copy size={15} /> {copied ? t.copied : t.copy}
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => window.print()}>
            <Printer size={15} /> {t.print}
          </Button>
        </div>
        <Alert tone="warning">
          <span className="flex gap-2">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            {t.recoveryWarning}
          </span>
        </Alert>
        <Checkbox checked={saved} onChange={setSaved}>
          {t.recoveryConfirm}
        </Checkbox>
        <Button className="w-full" disabled={!saved} onClick={() => s.confirmRecovery()}>
          {t.continue}
        </Button>
      </div>
    </AuthLayout>
  );
}
