import { type CardData, type LoginData, type NoteData, PROFILE_FIELDS, type ProfileData, TotpError, type VaultStore, fieldsOf, formatCardNumber, normalizeCardNumber, parseTotp, registrableDomain, tagsOf, withExtras } from '@my-password/core';
import { Plus, QrCode, WandSparkles, X } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Alert, Button, DetailHeader, DetailShell, Field, IconButton, Input, PasswordInput, Select, Tooltip, cx, inputClass } from '../components/ui';
import { GeneratorDialog } from '../generator/GeneratorDialog';
import { useT } from '../i18n';
import { saveErrorText } from '../saveError';
import { EntryIcon } from './EntryIcon';
import { FieldsEditor, TagsInput } from './FormExtras';
import { type KindId, KINDS, type ListData } from './kinds';
import { QrScanError, imageFromClipboard, scanTotpQr } from './qr';

type Category = { id: string; name: string };

/** Raised by a form's `prepare` step to stop the save with a message for the person. */
class FormError extends Error {}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('space-y-4 rounded-card border bg-surface-raised p-4 shadow-raised sm:p-5', className)}>{children}</div>;
}

function CategoryField({ value, categories, onChange }: { value: string | null; categories: Category[]; onChange: (id: string | null) => void }) {
  const t = useT();
  return (
    <Field label={t.category}>
      {(id) => (
        <Select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">{t.uncategorized}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

type FieldsProps<D> = { d: D; set: <K extends keyof D>(k: K, v: D[K]) => void; categories: Category[]; store: VaultStore };

function LoginForm({ d, set, categories, store, short, onMore }: FieldsProps<LoginData> & { short?: boolean; onMore?: () => void }) {
  const t = useT();
  const [genOpen, setGenOpen] = useState(false);
  const [pwKey, setPwKey] = useState(0);
  const qrFile = useRef<HTMLInputElement>(null);
  const [qr, setQr] = useState<{ error: string | null; done: boolean; busy?: boolean }>({ error: null, done: false });
  /** Reads a 2FA setup QR code from a chosen or pasted picture, here in the page, and fills the key. */
  async function scan(file: Blob | undefined | null) {
    if (!file) return;
    setQr({ error: null, done: false, busy: true });
    try {
      set('totp', await scanTotpQr(file));
      setQr({ error: null, done: true });
    } catch (e) {
      const code = e instanceof QrScanError ? e.code : 'not_found';
      setQr({ error: code === 'too_large' ? t.qrTooLarge : code === 'not_totp' ? t.qrNotTotp : t.qrNotFound, done: false });
    } finally {
      if (qrFile.current) qrFile.current.value = '';
    }
  }
  const totpField = (
    <>
        <Field
          label={t.totp}
          error={qr.error}
          hint={
            <>
              {t.totpHint} {t.scanQrHint}
              {qr.done && <span className="mt-1 block font-medium text-success-text">{t.qrFound}</span>}
            </>
          }
        >
          {(id) => (
            <div className="flex gap-2">
              <Input
                id={id}
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 font-mono"
                value={d.totp ?? ''}
                onChange={(e) => {
                  setQr({ error: null, done: false });
                  set('totp', e.target.value);
                }}
                onPaste={(e) => {
                  // A pasted picture is scanned; pasted text goes into the field as usual.
                  const image = imageFromClipboard(e.clipboardData);
                  if (!image) return;
                  e.preventDefault();
                  void scan(image);
                }}
              />
              <input ref={qrFile} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="totp-qr-file" onChange={(e) => void scan(e.target.files?.[0])} />
              <Button type="button" variant="secondary" disabled={qr.busy} onClick={() => qrFile.current?.click()} className="shrink-0 px-3">
                <QrCode size={16} /> <span className="max-sm:sr-only">{t.scanQr}</span>
              </Button>
            </div>
          )}
        </Field>
    </>
  );
  if (short) {
    // "Add 2FA code": what an authenticator app asks for; everything else is one click away.
    return (
      <Card>
        <Field label={t.name}>{(id) => <Input id={id} autoFocus value={d.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        {totpField}
        <Field label={t.username}>{(id) => <Input id={id} autoComplete="off" spellCheck={false} value={d.username} onChange={(e) => set('username', e.target.value)} />}</Field>
        <Button type="button" variant="ghost" size="sm" className="-ml-1.5" onClick={onMore}>
          <Plus size={14} /> {t.moreFields}
        </Button>
      </Card>
    );
  }
  return (
    <>
      <Card>
        <Field label={t.name}>{(id) => <Input id={id} autoFocus value={d.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        <Field label={t.username}>{(id) => <Input id={id} autoComplete="off" spellCheck={false} value={d.username} onChange={(e) => set('username', e.target.value)} />}</Field>
        <Field label={t.password}>
          {(id) => (
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <PasswordInput key={pwKey} id={id} autoComplete="new-password" value={d.password} onChange={(e) => set('password', e.target.value)} showLabel={t.show} hideLabel={t.hide} />
              </div>
              <Tooltip label={t.generator}>
                <Button type="button" variant="secondary" onClick={() => setGenOpen(true)} aria-label={t.generator} className="px-3">
                  <WandSparkles size={16} />
                </Button>
              </Tooltip>
            </div>
          )}
        </Field>
        {totpField}
      </Card>
      <Card>
        <div className="space-y-2">
          <span className="block text-sm font-medium text-fg">{t.urls}</span>
          {d.urls.map((u, i) => (
            <div key={i} className="flex gap-2">
              <Input
                aria-label={`${t.urls} ${i + 1}`}
                placeholder="https://"
                inputMode="url"
                className="min-w-0"
                value={u.url}
                onChange={(e) => set('urls', d.urls.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
              />
              <Select
                aria-label={t.matchDomain}
                className="w-32 shrink-0 sm:w-36"
                value={u.match}
                onChange={(e) => set('urls', d.urls.map((x, j) => (j === i ? { ...x, match: e.target.value as 'domain' | 'host' } : x)))}
                options={[
                  { value: 'domain', label: t.matchDomain },
                  { value: 'host', label: t.matchHost },
                ]}
              />
              <IconButton label={t.delete} className="mt-1" onClick={() => set('urls', d.urls.filter((_, j) => j !== i))}>
                <X size={15} />
              </IconButton>
            </div>
          ))}
          <Button type="button" variant="ghost" size="sm" className="-ml-1.5" onClick={() => set('urls', [...d.urls, { url: '', match: 'domain' }])}>
            <Plus size={14} /> {t.addUrl}
          </Button>
        </div>
      </Card>
      <Card>
        <CategoryField value={d.categoryId} categories={categories} onChange={(v) => set('categoryId', v)} />
        <Field label={t.notes}>{(id) => <textarea id={id} rows={4} className={cx(inputClass, 'h-auto py-2')} value={d.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
      </Card>
      <GeneratorDialog
        open={genOpen}
        onOpenChange={setGenOpen}
        store={store}
        onUse={(pw) => {
          set('password', pw);
          setPwKey((k) => k + 1);
        }}
      />
    </>
  );
}

function NoteForm({ d, set, categories }: FieldsProps<NoteData>) {
  const t = useT();
  return (
    <>
      <Card>
        <Field label={t.noteTitle}>{(id) => <Input id={id} autoFocus value={d.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        <Field label={t.noteBody}>
          {(id) => <textarea id={id} rows={12} spellCheck={false} className={cx(inputClass, 'h-auto py-2 font-mono text-ui leading-relaxed')} value={d.notes} onChange={(e) => set('notes', e.target.value)} />}
        </Field>
      </Card>
      <Card>
        <CategoryField value={d.categoryId} categories={categories} onChange={(v) => set('categoryId', v)} />
      </Card>
    </>
  );
}

function ProfileForm({ d, set, categories }: FieldsProps<ProfileData>) {
  const t = useT();
  return (
    <>
      <Card>
        <Field label={t.profileName}>{(id) => <Input id={id} autoFocus value={d.name} onChange={(e) => set('name', e.target.value)} />}</Field>
      </Card>
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          {PROFILE_FIELDS.map((f) => (
            <div key={f} className={f === 'fullName' || f === 'address1' || f === 'address2' ? 'sm:col-span-2' : undefined}>
              <Field label={t.profileFields[f]}>
                {(id) => <Input id={id} autoComplete="off" type={f === 'email' ? 'email' : f === 'phone' ? 'tel' : 'text'} value={d[f]} onChange={(e) => set(f, e.target.value)} />}
              </Field>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <CategoryField value={d.categoryId} categories={categories} onChange={(v) => set('categoryId', v)} />
      </Card>
    </>
  );
}

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

function CardForm({ d, set, categories }: FieldsProps<CardData>) {
  const t = useT();
  return (
    <>
      <Card>
        <Field label={t.name}>{(id) => <Input id={id} autoFocus value={d.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        <Field label={t.cardholder}>{(id) => <Input id={id} autoComplete="off" spellCheck={false} value={d.cardholder} onChange={(e) => set('cardholder', e.target.value)} />}</Field>
        <Field label={t.cardNumber}>
          {(id) => <Input id={id} autoComplete="off" inputMode="numeric" spellCheck={false} className="font-mono" value={formatCardNumber(d.number)} onChange={(e) => set('number', normalizeCardNumber(e.target.value))} />}
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label={t.cardExpMonth}>
            {(id) => (
              <Select id={id} value={d.expMonth} onChange={(e) => set('expMonth', e.target.value)}>
                <option value="">--</option>
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t.cardExpYear}>
            {(id) => <Input id={id} autoComplete="off" inputMode="numeric" maxLength={4} placeholder="2030" value={d.expYear} onChange={(e) => set('expYear', e.target.value.replace(/\D/g, ''))} />}
          </Field>
          <Field label={t.cardCvv}>
            {(id) => <PasswordInput id={id} autoComplete="off" inputMode="numeric" maxLength={4} value={d.cvv} onChange={(e) => set('cvv', e.target.value.replace(/\D/g, ''))} showLabel={t.show} hideLabel={t.hide} />}
          </Field>
        </div>
      </Card>
      <Card>
        <CategoryField value={d.categoryId} categories={categories} onChange={(v) => set('categoryId', v)} />
        <Field label={t.notes}>{(id) => <textarea id={id} rows={3} className={cx(inputClass, 'h-auto py-2')} value={d.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
      </Card>
    </>
  );
}

/** Tidies a draft before it is saved (trim, default the name); throws FormError to stop with a message. */
function prepare(raw: ListData, messages: { totp: string; expiry: string; totpRequired: string }, opts: { totpOnly?: boolean } = {}): ListData {
  // Empty tags/fields leave no key behind, so an item that never used them keeps its old shape.
  const d = withExtras(raw, { tags: raw.tags ?? [], fields: raw.fields ?? [] });
  if (d.kind === 'card') {
    const year = d.expYear.trim();
    if (year && !/^(\d{2}|\d{4})$/.test(year)) throw new FormError(messages.expiry);
    return { ...d, name: d.name.trim() || d.cardholder.trim(), cardholder: d.cardholder.trim(), number: normalizeCardNumber(d.number), expYear: year.length === 2 ? `20${year}` : year };
  }
  if (d.kind === 'note') return { ...d, name: d.name.trim() || d.notes.split('\n')[0]!.slice(0, 60) };
  if (d.kind === 'profile') return { ...d, name: d.name.trim() || d.fullName.trim() };
  const urls = d.urls.map((u) => ({ ...u, url: u.url.trim() })).filter((u) => u.url);
  let name = d.name.trim() || (urls[0] && registrableDomain(urls[0].url)) || '';
  let username = d.username;
  const totp = (d.totp ?? '').trim();
  if (!totp && opts.totpOnly) throw new FormError(messages.totpRequired);
  if (totp) {
    try {
      const p = parseTotp(totp);
      name ||= p.issuer ?? p.account ?? ''; // a 2FA code named after who issued it, as authenticator apps do
      if (opts.totpOnly && !username.trim()) username = p.account ?? '';
    } catch (err) {
      throw new FormError(err instanceof TotpError ? messages.totp : String(err));
    }
  }
  // passwordUpdatedAt and history are maintained by withPasswordChange on save.
  return { ...d, name, username, urls, totp: totp || undefined };
}

/**
 * The edit form for an item of any kind, new or existing: a fixed header with Cancel/Save over
 * cards of inputs. Reports whether the draft differs from what it started as (`onDirtyChange`),
 * so the caller can ask before the edits are thrown away.
 */
export function ItemForm({ kind, isNew, totpOnly = false, initial, categories, knownTags = [], store, onSave, onCancel, onDirtyChange }: {
  kind: KindId;
  isNew: boolean;
  /** "Add 2FA code": the short login form, which needs a 2FA key. */
  totpOnly?: boolean;
  initial: ListData;
  categories: Category[];
  /** Tags used elsewhere in the vault, offered while typing. */
  knownTags?: string[];
  store: VaultStore;
  onSave: (d: ListData) => Promise<void>;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const t = useT();
  const formId = useId();
  const def = KINDS[kind];
  // Tags and fields are read tolerantly once; an item without them starts (and stays) without the keys.
  const [d, setD] = useState<ListData>(() => withExtras(initial, { tags: tagsOf(initial), fields: fieldsOf(initial) }));
  const [busy, setBusy] = useState(false);
  const [short, setShort] = useState(totpOnly);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const start = useRef(JSON.stringify(d));
  const dirty = JSON.stringify(d) !== start.current;

  const report = useRef(onDirtyChange);
  report.current = onDirtyChange;
  useEffect(() => report.current?.(dirty), [dirty]);
  useEffect(() => () => report.current?.(false), []);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [error]);

  // The three kinds share this component, so `set` is typed loosely here and strictly in each form.
  const set = (k: string, v: unknown) => setD((x) => ({ ...x, [k]: v }) as ListData);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSave(prepare(d, { totp: t.totpInvalid, expiry: t.cardExpiryInvalid, totpRequired: t.totpRequired }, { totpOnly }));
    } catch (err) {
      setError(err instanceof FormError ? err.message : saveErrorText(t, err));
      setBusy(false);
    }
  }

  const fields = { categories, store, set: set as never };
  return (
    <form id={formId} onSubmit={submit} noValidate className="h-full">
      <DetailShell
        header={
          <DetailHeader
            icon={<EntryIcon data={d} size={36} />}
            title={totpOnly ? t.newTotpTitle : isNew ? def.newLabel(t) : def.editLabel(t)}
            subtitle={t.kindNames[kind]}
            actions={
              <>
                <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                  {t.cancel}
                </Button>
                <Button type="submit" size="sm" disabled={busy} className="min-w-16">
                  {busy ? t.saving : t.save}
                </Button>
              </>
            }
          />
        }
      >
        {error && (
          <div ref={errorRef}>
            <Alert>{error}</Alert>
          </div>
        )}
        {d.kind === 'login' ? <LoginForm d={d} {...fields} short={short} onMore={() => setShort(false)} /> : d.kind === 'note' ? <NoteForm d={d} {...fields} /> : d.kind === 'card' ? <CardForm d={d} {...fields} /> : <ProfileForm d={d} {...fields} />}
        {!short && (
          <>
            <Card>
              <TagsInput value={d.tags ?? []} onChange={(tags) => set('tags', tags)} known={knownTags} />
            </Card>
            <Card>
              <FieldsEditor value={d.fields ?? []} onChange={(f) => set('fields', f)} />
            </Card>
          </>
        )}
      </DetailShell>
    </form>
  );
}
