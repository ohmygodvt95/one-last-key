import { registrableDomain } from '@my-password/core';
import { Badge, Button, DetailHeader, Field, IconButton, Input, Spinner, cx } from '@my-password/ui';
import { ChevronLeft, ScanLine, SquareDashedMousePointer } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useState } from 'react';
import { errorText, t } from '../i18n';
import { type ItemSummary, type ScanOutcome, type TotpDraft, type TotpTarget, rpc } from '../shared/messages';
import { Shell } from './App';
import { CodeRow } from './Codes';
import { Notice } from './Notice';

type Step = { step: 'choose' } | { step: 'confirm'; draft: TotpDraft } | { step: 'done'; item: ItemSummary };

const originOf = (url: string | null) => {
  try {
    return url ? new URL(url).origin : '';
  } catch {
    return '';
  }
};

/** Where the key goes: a login it could belong to (the suggested one picked), or a new item. */
function Confirm({ draft, onSaved }: { draft: TotpDraft; onSaved: (item: ItemSummary) => void }) {
  const [choice, setChoice] = useState<string>(draft.suggested ?? 'new');
  const [name, setName] = useState(draft.issuer || (draft.pageUrl ? (registrableDomain(draft.pageUrl) ?? '') : ''));
  const [username, setUsername] = useState(draft.account);
  const [url, setUrl] = useState(originOf(draft.pageUrl));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picked = draft.targets.find((x) => x.id === choice);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const target: TotpTarget = picked ? { id: picked.id } : { name: name.trim() || registrableDomain(url) || url || t.addCode, url, username };
    setBusy(true);
    setError(null);
    try {
      const { id } = await rpc<{ id: string }>({ type: 'saveTotp', target });
      const shown = picked ?? { name: 'name' in target ? target.name : '', username, url };
      onSaved({ id, kind: 'login', name: shown.name, username: shown.username, url: shown.url, categoryId: null, favorite: false, insecure: false, hasTotp: true });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  const option = (id: string, label: string, sub: string, hasTotp = false) => (
    <label key={id} className={cx('flex cursor-pointer items-center gap-2.5 rounded-control border px-3 py-2', choice === id ? 'border-accent bg-accent-soft' : 'hover:bg-surface-hover')}>
      <input type="radio" name="target" value={id} checked={choice === id} onChange={() => setChoice(id)} className="accent-[var(--color-accent)]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui font-medium">{label}</span>
        {sub && <span className="block truncate text-xs text-fg-subtle">{sub}</span>}
      </span>
      {hasTotp && <Badge tone="warning">{t.hasCode}</Badge>}
    </label>
  );
  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 text-xs font-medium text-fg-muted">{t.saveTo}</legend>
          {draft.targets.map((x) => option(x.id, x.name, x.username || registrableDomain(x.url) || '', x.hasTotp))}
          {option('new', t.newItem, '')}
        </fieldset>
        {picked?.hasTotp && <Notice tone="warning">{t.replaceCode}</Notice>}
        {!picked && (
          <div className="space-y-3">
            <Field label={t.name}>{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
            <Field label={t.username}>{(id) => <Input id={id} autoComplete="off" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />}</Field>
            <Field label={t.url}>{(id) => <Input id={id} inputMode="url" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} />}</Field>
          </div>
        )}
        {error && <Notice>{error}</Notice>}
      </div>
      <div className="flex shrink-0 gap-2 border-t bg-surface p-3">
        <Button type="submit" className="flex-1" disabled={busy}>
          {busy && <Spinner size={15} />}
          {t.save}
        </Button>
      </div>
    </form>
  );
}

/**
 * "Add 2FA code" in the popup: scan the QR code the open page shows (all of it, or a box the person
 * drags), or type the key; then pick the login it belongs to, and see the first code to finish the setup.
 */
export function AddCode({ initial, onClose, onCopy }: { initial: ScanOutcome | null; onClose: () => void; onCopy: (item: ItemSummary) => void }) {
  const [s, setS] = useState<Step>(initial && 'draft' in initial ? { step: 'confirm', draft: initial.draft } : { step: 'choose' });
  const [error, setError] = useState<string | null>(initial && 'error' in initial ? errorText({ code: initial.error }) : null);
  const [busy, setBusy] = useState<'page' | 'key' | null>(null);
  const [key, setKey] = useState('');

  const run = async (what: 'page' | 'key', msg: object) => {
    setBusy(what);
    setError(null);
    try {
      setS({ step: 'confirm', draft: await rpc<TotpDraft>(msg) });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const pickArea = async () => {
    setError(null);
    try {
      await rpc({ type: 'scanArea' });
      window.close(); // the page takes over; the popup comes back with what the box held
    } catch (e) {
      setError(errorText(e));
    }
  };
  const back = () => (s.step === 'confirm' ? setS({ step: 'choose' }) : onClose());
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault(); // back instead of closing the popup
    back();
  };

  return (
    <div onKeyDown={onKeyDown}>
      <Shell bare>
        <div className="mp-rise flex min-h-0 flex-1 flex-col">
          <DetailHeader
            leading={
              s.step !== 'done' && (
                <IconButton label={t.back} className="-ml-1" onClick={back}>
                  <ChevronLeft size={18} />
                </IconButton>
              )
            }
            title={s.step === 'done' ? t.codeSaved : t.addCode}
            subtitle={s.step === 'confirm' ? [s.draft.issuer, s.draft.account].filter(Boolean).join(' · ') || undefined : undefined}
          />
          {s.step === 'choose' && (
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
              <p className="text-ui text-fg-muted">{t.addCodeLead}</p>
              <Button className="w-full" disabled={!!busy} onClick={() => void run('page', { type: 'scanPage' })}>
                {busy === 'page' ? <Spinner size={15} /> : <ScanLine size={16} />}
                {busy === 'page' ? t.scanning : t.scanPage}
              </Button>
              <Button variant="secondary" className="w-full" disabled={!!busy} onClick={() => void pickArea()}>
                <SquareDashedMousePointer size={16} />
                {t.scanArea}
              </Button>
              {error && (
                <Notice onDismiss={() => setError(null)} dismissLabel={t.dismiss}>
                  {error}
                </Notice>
              )}
              <div className="flex items-center gap-2 pt-1 text-2xs font-medium tracking-wide text-fg-subtle uppercase">
                <span className="h-px flex-1 bg-border" />
                {t.orTypeKey}
                <span className="h-px flex-1 bg-border" />
              </div>
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run('key', { type: 'checkTotpKey', key });
                }}
              >
                <Field label={t.totpKey}>
                  {(id) => <Input id={id} autoComplete="off" spellCheck={false} placeholder={t.totpKeyPlaceholder} value={key} onChange={(e) => setKey(e.target.value)} />}
                </Field>
                <Button type="submit" variant="secondary" className="w-full" disabled={!!busy || !key.trim()}>
                  {busy === 'key' && <Spinner size={15} />}
                  {t.next}
                </Button>
              </form>
            </div>
          )}
          {s.step === 'confirm' && <Confirm draft={s.draft} onSaved={(item) => setS({ step: 'done', item })} />}
          {s.step === 'done' && (
            <>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                <ul className="rounded-control border">
                  <CodeRow item={s.item} onCopy={onCopy} onError={(e) => setError(errorText(e))} />
                </ul>
                <p className="text-ui text-fg-muted">{t.codeSavedHint}</p>
                {error && <Notice>{error}</Notice>}
              </div>
              <div className="flex shrink-0 gap-2 border-t bg-surface p-3">
                <Button className="flex-1" onClick={onClose}>
                  {t.done}
                </Button>
              </div>
            </>
          )}
        </div>
      </Shell>
    </div>
  );
}
