import {
  ApiError,
  type EncryptedExport,
  type ImportPlan,
  type ParsedImport,
  type VaultStore,
  IMPORT_MAX_BYTES,
  ImportFormatError,
  WrongPasswordError,
  decryptExport,
  detectAndParse,
  parseExportJson,
  prepareImport,
  plainExportToImport,
  runImport,
  importTotal,
} from '@my-password/core';
import { FileUp } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { Alert, Button, Field, PasswordInput } from '../components/ui';
import { useT } from '../i18n';

type Step =
  | { kind: 'idle' }
  | { kind: 'password'; file: string; enc: EncryptedExport }
  | { kind: 'preview'; file: string; parsed: ParsedImport; plan: ImportPlan }
  | { kind: 'running'; done: number; total: number }
  | { kind: 'done'; imported: number; updated: number; failed: { name: string; error: string }[] };

export function ImportSection({ store }: { store: VaultStore }) {
  const t = useT();
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const preview = async (file: string, parsed: ParsedImport) =>
    setStep({ kind: 'preview', file, parsed, plan: await prepareImport(store, parsed) });

  async function onFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    // Checked before the file is read: an import file is untrusted and could be anything.
    if (f.size > IMPORT_MAX_BYTES) {
      if (fileRef.current) fileRef.current.value = '';
      return setError(t.importErrors.too_large);
    }
    const text = await f.text();
    try {
      await preview(f.name, detectAndParse(text));
    } catch (e) {
      if (e instanceof ImportFormatError && e.code === 'encrypted') {
        const enc = parseExportJson(text) as EncryptedExport;
        setPw('');
        setStep({ kind: 'password', file: f.name, enc });
      } else if (e instanceof ImportFormatError) setError(t.importErrors[e.code]);
      else if (e instanceof ApiError) setError(`${t.syncFailed}: ${e.code}`);
      else setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function decrypt(e: FormEvent) {
    e.preventDefault();
    if (step.kind !== 'password') return;
    setBusy(true);
    setError(null);
    try {
      await preview(step.file, plainExportToImport(await decryptExport(step.enc, pw)));
      setPw('');
    } catch (err) {
      setError(err instanceof WrongPasswordError ? t.wrongFilePassword : err instanceof ImportFormatError ? t.importErrors[err.code] : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function run() {
    if (step.kind !== 'preview') return;
    const parsed = step.parsed;
    setStep({ kind: 'running', done: 0, total: importTotal(step.plan) });
    try {
      // Re-plan right before writing: something may have synced since the preview.
      const plan = await prepareImport(store, parsed);
      const res = await runImport(store, plan, (done, total) => setStep({ kind: 'running', done, total }));
      setStep({ kind: 'done', ...res });
    } catch (e) {
      setError(e instanceof ApiError ? `${t.syncFailed}: ${e.code}` : String(e));
      setStep({ kind: 'idle' });
    }
  }

  const reset = () => {
    setStep({ kind: 'idle' });
    setError(null);
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-semibold">{t.importTitle}</h2>
        <p className="mt-1 text-sm text-fg-muted">{t.importBody}</p>
      </div>

      {(step.kind === 'idle' || step.kind === 'done') && (
        <div>
          <input ref={fileRef} type="file" accept=".csv,.json,text/csv,application/json" className="sr-only" id="import-file" aria-label={t.chooseFile} onChange={(e) => void onFile(e.target.files?.[0])} />
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            <FileUp size={16} /> {step.kind === 'done' ? t.importAnother : t.chooseFile}
          </Button>
        </div>
      )}

      {step.kind === 'password' && (
        <form onSubmit={decrypt} className="space-y-3 rounded-lg border border-border p-4">
          <p className="text-sm text-fg-muted">
            <span className="font-medium text-fg">{step.file}</span> — {t.filePasswordBody}
          </p>
          <Field label={t.filePassword}>
            {(id) => <PasswordInput id={id} autoFocus autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || !pw}>
              {busy ? t.decrypting : t.decrypt}
            </Button>
            <Button type="button" variant="ghost" onClick={reset}>
              {t.cancel}
            </Button>
          </div>
        </form>
      )}

      {step.kind === 'preview' && (
        <div className="space-y-4 rounded-lg border border-border p-4">
          <div className="text-sm">
            <span className="font-medium">{step.file}</span>
            <span className="text-fg-subtle"> · {t.sourceNames[step.parsed.source]}</span>
          </div>
          <dl data-testid="import-preview" className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
            <dt className="text-fg-muted">{t.willImport}</dt>
            <dd data-testid="count-import" className="text-right font-semibold tabular-nums">{step.plan.logins.length}</dd>
            {step.plan.profiles.length > 0 && (
              <>
                <dt className="text-fg-muted">{t.profilesToImport}</dt>
                <dd data-testid="count-profiles" className="text-right tabular-nums">{step.plan.profiles.length}</dd>
              </>
            )}
            {step.plan.cards.length > 0 && (
              <>
                <dt className="text-fg-muted">{t.cardsToImport}</dt>
                <dd data-testid="count-cards" className="text-right tabular-nums">{step.plan.cards.length}</dd>
              </>
            )}
            <dt className="text-fg-muted">{t.duplicatesSkipped}</dt>
            <dd data-testid="count-duplicates" className="text-right tabular-nums">{step.plan.duplicates}</dd>
            {step.plan.totpAdds.length > 0 && (
              <>
                <dt className="text-fg-muted">{t.totpToAdd}</dt>
                <dd data-testid="count-totp-adds" className="text-right tabular-nums">{step.plan.totpAdds.length}</dd>
              </>
            )}
            {step.plan.notes.length > 0 && (
              <>
                <dt className="text-fg-muted">{t.secureNotesSkipped}</dt>
                <dd data-testid="count-notes" className="text-right tabular-nums">{step.plan.notes.length}</dd>
              </>
            )}
            {step.parsed.skipped.some((s) => s.reason === 'empty') && (
              <>
                <dt className="text-fg-muted">{t.emptyRowsSkipped}</dt>
                <dd className="text-right tabular-nums">{step.parsed.skipped.filter((s) => s.reason === 'empty').length}</dd>
              </>
            )}
            {step.parsed.skipped.some((s) => s.reason === 'unsupported') && (
              <>
                <dt className="text-fg-muted">{t.unsupportedSkipped}</dt>
                <dd data-testid="count-unsupported" className="text-right tabular-nums">{step.parsed.skipped.filter((s) => s.reason === 'unsupported').length}</dd>
              </>
            )}
            {step.plan.newCategories.length > 0 && (
              <>
                <dt className="text-fg-muted">{t.newCategories}</dt>
                <dd data-testid="new-categories" className="text-right">{step.plan.newCategories.join(', ')}</dd>
              </>
            )}
          </dl>
          <div className="flex gap-2">
            <Button onClick={() => void run()} disabled={importTotal(step.plan) === 0}>
              {t.importButton}
            </Button>
            <Button variant="ghost" onClick={reset}>
              {t.cancel}
            </Button>
          </div>
          {importTotal(step.plan) === 0 && <p className="text-sm text-fg-subtle">{t.nothingToImport}</p>}
        </div>
      )}

      {step.kind === 'running' && (
        <div className="space-y-2" role="status">
          <div className="text-sm">
            {t.importing} {step.done}/{step.total}
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-border">
            <div className="h-full bg-accent transition-[width]" style={{ width: `${step.total ? (step.done / step.total) * 100 : 100}%` }} />
          </div>
        </div>
      )}

      {step.kind === 'done' && (
        <Alert tone={step.failed.length ? 'warning' : 'info'}>
          <div data-testid="import-result">
            {t.importDone}: {t.imported} {step.imported}
            {step.updated > 0 && <>, {t.totpAdded(step.updated)}</>}
            {step.failed.length > 0 && (
              <div className="mt-1">
                {t.importFailed}:
                <ul className="list-disc pl-5">
                  {step.failed.map((f, i) => (
                    <li key={i}>
                      {f.name} ({f.error === 'item_too_large' ? t.itemTooLarge : f.error === 'item_limit' ? t.itemLimit : f.error})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Alert>
      )}

      {error && <Alert>{error}</Alert>}
    </section>
  );
}
