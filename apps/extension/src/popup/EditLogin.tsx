import { registrableDomain } from '@my-password/core';
import { Button, DetailHeader, Field, IconButton, Input, PasswordInput, Spinner, Tooltip } from '@my-password/ui';
import { ChevronLeft, WandSparkles } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useState } from 'react';
import { errorText, t } from '../i18n';
import { type LoginForm, rpc } from '../shared/messages';
import { Shell } from './App';
import { Notice } from './Notice';

/** Quick add / edit of a login. Everything else about an item is edited in the web vault. */
export function EditLogin({ initial, onCancel, onSaved }: { initial: LoginForm; onCancel: () => void; onSaved: () => void }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pwKey, setPwKey] = useState(0);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await rpc({ type: 'saveLogin', login: { ...f, name: f.name.trim() || (registrableDomain(f.url) ?? f.url) } });
      onSaved();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault(); // back to the list instead of closing the popup with the form
    onCancel();
  };
  return (
    <div onKeyDown={onKeyDown}>
      <Shell bare>
        <form onSubmit={submit} className="mp-rise flex min-h-0 flex-1 flex-col">
          <DetailHeader
            leading={
              <IconButton label={t.back} className="-ml-1" onClick={onCancel}>
                <ChevronLeft size={18} />
              </IconButton>
            }
            title={initial.id ? t.editLoginTitle : t.addLogin}
            subtitle={registrableDomain(f.url) ?? undefined}
          />
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
            <Field label={t.name}>{(id) => <Input id={id} autoFocus={!initial.name} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
            <Field label={t.url}>{(id) => <Input id={id} inputMode="url" spellCheck={false} value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />}</Field>
            <Field label={t.username}>{(id) => <Input id={id} autoFocus={!!initial.name && !initial.id} autoComplete="off" spellCheck={false} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />}</Field>
            <Field label={t.password}>
              {(id) => (
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <PasswordInput key={pwKey} id={id} autoComplete="off" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} showLabel={t.show} hideLabel={t.hide} />
                  </div>
                  <Tooltip label={t.generate} align="end">
                    <Button
                      type="button"
                      variant="secondary"
                      className="px-3"
                      aria-label={t.generate}
                      onClick={async () => {
                        try {
                          const { password } = await rpc<{ password: string }>({ type: 'generate' });
                          setF((x) => ({ ...x, password }));
                          setPwKey((k) => k + 1);
                        } catch (err) {
                          setError(errorText(err));
                        }
                      }}
                    >
                      <WandSparkles size={15} />
                    </Button>
                  </Tooltip>
                </div>
              )}
            </Field>
            {error && (
              <Notice onDismiss={() => setError(null)} dismissLabel={t.dismiss}>
                {error}
              </Notice>
            )}
          </div>
          <div className="flex shrink-0 gap-2 border-t bg-surface p-3">
            <Button type="submit" className="flex-1" disabled={busy}>
              {busy && <Spinner size={15} />}
              {t.save}
            </Button>
            <Button type="button" variant="secondary" onClick={onCancel}>
              {t.cancel}
            </Button>
          </div>
        </form>
      </Shell>
    </div>
  );
}
