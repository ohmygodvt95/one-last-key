import { Alert, Button, Dialog, Field, Input, PasswordInput } from '@my-password/ui';
import { type FormEvent, useState } from 'react';
import { errorText, t } from '../i18n';
import { type StateInfo, rpc } from '../shared/messages';

const MIN_LENGTH = 12; // as MIN_MASTER_LENGTH in background/vault.ts and the web

/**
 * Forgot the master password: this device still holds the vault key, so a code from the recovery
 * authenticator is enough to set a new one (docs/superpowers/specs/2026-12-08-device-recovery-totp-design.md).
 */
export function ResetPasswordDialog({ state, open, onOpenChange, onDone }: { state: StateInfo; open: boolean; onOpenChange: (o: boolean) => void; onDone: (s: StateInfo) => void }) {
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const close = (o: boolean) => {
    if (!o) {
      setCode('');
      setPassword('');
      setRepeat('');
      setError(null);
      setDone(false);
    }
    onOpenChange(o);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < MIN_LENGTH) return setError(t.errors.password_too_short!);
    if (password !== repeat) return setError(t.resetMismatch);
    setBusy(true);
    try {
      onDone(await rpc<StateInfo>({ type: 'resetMasterPassword', code: code.replace(/\s+/g, ''), password }));
      setDone(true);
      setPassword('');
      setRepeat('');
      setCode('');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close} title={t.resetTitle} closeLabel={t.close} size="sm">
      {done ? (
        <div className="space-y-3" data-testid="reset-done">
          <Alert tone="info">{t.resetDone}</Alert>
          <Button className="w-full" onClick={() => close(false)}>
            {t.close}
          </Button>
        </div>
      ) : !state.recoveryTotp ? (
        <div className="space-y-3">
          <p className="text-sm text-fg-muted">{t.resetNotEnabled}</p>
          <Button variant="secondary" className="w-full" onClick={() => close(false)}>
            {t.close}
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3" noValidate>
          <p className="text-sm text-fg-muted">{t.resetLead}</p>
          <Field label={t.resetCode}>
            {(id) => (
              <Input id={id} autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="font-mono tracking-widest" value={code} onChange={(e) => setCode(e.target.value)} />
            )}
          </Field>
          <Field label={t.resetNew}>
            {(id) => <PasswordInput id={id} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
          </Field>
          <Field label={t.resetConfirm}>
            {(id) => <PasswordInput id={id} autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
          </Field>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" className="w-full" disabled={busy || code.replace(/\s+/g, '').length !== 6 || !password}>
            {busy ? t.resetBusy : t.resetSubmit}
          </Button>
        </form>
      )}
    </Dialog>
  );
}
