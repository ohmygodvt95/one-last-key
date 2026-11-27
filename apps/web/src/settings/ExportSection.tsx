import { type VaultStore, buildPlainExport, encryptExport } from '@my-password/core';
import { Download, TriangleAlert } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Alert, Button, Checkbox, Field, PasswordInput, cx } from '../components/ui';
import { downloadJson, today } from '../download';
import { useT } from '../i18n';
import { MIN_MASTER_LENGTH, StrengthMeter } from '../screens/Setup';

export function ExportSection({ store }: { store: VaultStore }) {
  const t = useT();
  const [mode, setMode] = useState<'encrypted' | 'plain'>('encrypted');
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tooShort = pw.length < MIN_MASTER_LENGTH;
  const mismatch = pw !== confirm;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setDone(false);
    setError(null);
    if (mode === 'encrypted') {
      setTouched(true);
      if (tooShort || mismatch) return;
    } else if (!ack) return;
    setBusy(true);
    try {
      const plain = buildPlainExport(store.items());
      if (mode === 'encrypted') {
        downloadJson(`one-last-key-export-${today()}.json`, await encryptExport(plain, pw));
        setPw('');
        setConfirm('');
        setTouched(false);
      } else {
        downloadJson(`one-last-key-export-${today()}-plain.json`, plain);
        setAck(false);
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const option = (value: 'encrypted' | 'plain', label: string, hint: string) => (
    <label
      className={cx(
        'flex cursor-pointer gap-3 rounded-lg border p-3 text-sm',
        mode === value ? 'border-accent-500 bg-accent-50/60 dark:bg-accent-700/10' : 'border-zinc-200 dark:border-zinc-800',
      )}
    >
      <input type="radio" name="export-mode" className="mt-0.5 accent-accent-600" checked={mode === value} onChange={() => (setMode(value), setDone(false))} />
      <span>
        <span className="block font-medium">{label}</span>
        <span className="text-zinc-500">{hint}</span>
      </span>
    </label>
  );

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-semibold">{t.exportTitle}</h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t.exportBody}</p>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-2 sm:grid-cols-2">
          {option('encrypted', t.exportEncrypted, t.exportEncryptedHint)}
          {option('plain', t.exportPlain, t.exportPlainHint)}
        </div>
        {mode === 'encrypted' ? (
          <div className="space-y-3">
            <Field label={t.exportPassword} error={touched && tooShort ? t.passwordTooShort : null} hint={<StrengthMeter password={pw} />}>
              {(id) => <PasswordInput id={id} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
            </Field>
            <Field label={t.exportPasswordConfirm} error={touched && !tooShort && mismatch ? t.passwordMismatch : null}>
              {(id) => <PasswordInput id={id} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
            </Field>
          </div>
        ) : (
          <div className="space-y-3">
            <Alert tone="warning">
              <span className="flex gap-2">
                <TriangleAlert size={16} className="mt-0.5 shrink-0" />
                {t.exportPlainWarning}
              </span>
            </Alert>
            <Checkbox checked={ack} onChange={setAck}>
              {t.exportPlainConfirm}
            </Checkbox>
          </div>
        )}
        {store.errors.length > 0 && <Alert tone="warning">{t.exportSkipsCorrupt(store.errors.length)}</Alert>}
        <Button type="submit" disabled={busy || (mode === 'plain' && !ack)}>
          <Download size={16} /> {busy ? t.exporting : t.exportButton}
        </Button>
        {done && <Alert tone="info">{t.exportDone}</Alert>}
        {error && <Alert>{error}</Alert>}
      </form>
    </section>
  );
}
