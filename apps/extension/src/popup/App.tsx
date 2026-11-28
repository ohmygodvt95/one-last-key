import { Button, Field, Input, ItemAvatar, LogoTile, PasswordInput, SkeletonRows, Spinner, ToastProvider, cx } from '@my-password/ui';
import { ExternalLink } from 'lucide-react';
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { errorText, t } from '../i18n';
import { type StateInfo, rpc } from '../shared/messages';
import { AccountMenu, useSignOut } from './AccountMenu';
import { type AutoConnect, DEFAULT_SERVER_URL, serverScreenInitial, serverStep } from './defaultServer';
import { Notice } from './Notice';
import { VaultScreen } from './Vault';

/** The popup frame: a fixed size, so it does not jump between screens. */
export function Shell({ lead, actions, bare, children }: { lead?: ReactNode; actions?: ReactNode; /** No brand bar: the screen brings its own header (detail, edit). */ bare?: boolean; children: ReactNode }) {
  return (
    <div className="mx-auto flex h-[560px] w-[360px] flex-col overflow-hidden bg-surface-raised text-fg">
      {!bare && (
        <header className="flex h-12 shrink-0 items-center gap-2 border-b pr-2 pl-3">
          <LogoTile size={22} />
          {lead ?? <span className="text-sm font-semibold tracking-tight">{t.appName}</span>}
          {actions && <div className="ml-auto flex shrink-0 items-center gap-0.5">{actions}</div>}
        </header>
      )}
      {children}
    </div>
  );
}

/** A centred step outside the vault: connect, sign in, unlock. */
function Step({ top, title, body, children, footer, shaking, onShakeEnd }: { top?: ReactNode; title: string; body?: ReactNode; children: ReactNode; footer?: ReactNode; shaking?: boolean; onShakeEnd?: () => void }) {
  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-surface px-5 py-6">
      <div className={cx('mp-rise my-auto', shaking && 'animate-shake')} onAnimationEnd={(e) => e.animationName === 'olk-shake' && onShakeEnd?.()}>
        <div className="mb-5 flex flex-col items-center text-center">
          {top}
          <h1 className={cx('text-md font-semibold', !!top && 'mt-3')}>{title}</h1>
          {body && <div className="mt-1 max-w-full text-ui text-fg-muted">{body}</div>}
        </div>
        <div className="space-y-3">{children}</div>
      </div>
      {footer && <div className="mt-4 shrink-0 text-center text-ui text-fg-subtle">{footer}</div>}
    </main>
  );
}

const linkClass = 'focus-ring rounded underline underline-offset-2 hover:text-fg';
const BigTile = () => <LogoTile size={48} />;

export function App() {
  const [state, setState] = useState<StateInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      setState(await rpc<StateInfo>({ type: 'state' }));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);

  // First run: connect to the build's default server without asking (see defaultServer.ts).
  const [auto, setAuto] = useState<AutoConnect>('idle');
  const [autoError, setAutoError] = useState<string | null>(null);
  const step = state ? serverStep(state, DEFAULT_SERVER_URL, auto) : null;
  useEffect(() => {
    if (step !== 'connect' || auto !== 'idle') return;
    setAuto('connecting');
    rpc<StateInfo>({ type: 'setServer', url: DEFAULT_SERVER_URL }).then(
      (next) => {
        setState(next);
        setAuto('idle');
      },
      (e) => {
        setAutoError(errorText(e));
        setAuto('failed');
      },
    );
  }, [step, auto]);

  return <ToastProvider className="!bottom-11">{screen()}</ToastProvider>;

  function screen() {
    if (!state || step === 'connect') {
      return (
        <Shell>
          {error ? (
            <main className="flex-1 space-y-3 p-3">
              <Notice>{error}</Notice>
              <Button variant="secondary" className="w-full" onClick={() => void refresh()}>
                {t.retry}
              </Button>
            </main>
          ) : (
            <SkeletonRows count={7} label={t.loading} className="mp-fade flex-1 p-1.5 pt-3" />
          )}
        </Shell>
      );
    }
    switch (state.status) {
      case 'noServer':
        return <ServerScreen onDone={setState} initial={serverScreenInitial(state, DEFAULT_SERVER_URL)} initialError={auto === 'failed' ? autoError : null} />;
      case 'signedOut':
        return <SignInScreen state={state} onChangeServer={() => setState({ ...state, status: 'noServer' })} />;
      case 'needsSetup':
        return <NeedsSetupScreen state={state} onDone={setState} />;
      case 'locked':
        return <UnlockScreen state={state} onDone={refresh} onSignedOut={setState} />;
      case 'unlocked':
        return <VaultScreen state={state} onLocked={refresh} onSignedOut={setState} />;
    }
  }
}

function ServerScreen({ onDone, initial, initialError = null }: { onDone: (s: StateInfo) => void; initial: string; initialError?: string | null }) {
  const [url, setUrl] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await rpc<StateInfo>({ type: 'setServer', url }));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  return (
    <Shell>
      <Step top={<BigTile />} title={t.serverTitle} body={t.serverBody}>
        <form onSubmit={submit} className="space-y-3">
          <Field label={t.serverUrl}>{(id) => <Input id={id} autoFocus placeholder="https://onelastkey.com" inputMode="url" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} />}</Field>
          {error && <Notice onDismiss={() => setError(null)} dismissLabel={t.dismiss}>{error}</Notice>}
          <Button type="submit" className="w-full" disabled={busy || !url.trim()}>
            {busy && <Spinner size={15} />}
            {busy ? t.connecting : t.connect}
          </Button>
        </form>
      </Step>
    </Shell>
  );
}

function SignInScreen({ state, onChangeServer }: { state: StateInfo; onChangeServer: () => void }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell>
      <Step
        top={<BigTile />}
        title={t.signInTitle}
        body={
          <>
            <span className="block font-medium text-fg">{t.sloganKey}</span>
            <span className="mt-1 block">{t.signInBody}</span>
          </>
        }
        footer={
          <>
            <span className="block truncate">{state.serverUrl?.replace(/^https?:\/\//, '')}</span>
            <button type="button" className={cx(linkClass, 'mt-1')} onClick={onChangeServer}>
              {t.changeServer}
            </button>
          </>
        }
      >
        {error && <Notice onDismiss={() => setError(null)} dismissLabel={t.dismiss}>{error}</Notice>}
        <Button
          autoFocus
          className="w-full"
          onClick={async () => {
            try {
              await rpc({ type: 'signIn' });
              window.close();
            } catch (e) {
              setError(errorText(e));
            }
          }}
        >
          {t.signIn}
        </Button>
      </Step>
    </Shell>
  );
}

function NeedsSetupScreen({ state, onDone }: { state: StateInfo; onDone: (s: StateInfo) => void }) {
  const [error, setError] = useState<string | null>(null);
  const { signOut, dialog } = useSignOut(onDone, (e) => setError(errorText(e)));
  return (
    <Shell lead={<AccountMenu state={state} onSignOut={() => setTimeout(() => void signOut())} />}>
      <Step top={<BigTile />} title={t.needsSetupTitle} body={t.needsSetupBody}>
        {error && <Notice onDismiss={() => setError(null)} dismissLabel={t.dismiss}>{error}</Notice>}
        {state.webUrl && (
          <Button className="w-full" onClick={() => void chrome.tabs.create({ url: state.webUrl! })}>
            <ExternalLink size={15} /> {t.openWebVault}
          </Button>
        )}
      </Step>
      {dialog}
    </Shell>
  );
}

function UnlockScreen({ state, onDone, onSignedOut }: { state: StateInfo; onDone: () => void; onSignedOut: (s: StateInfo) => void }) {
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const pwRef = useRef<HTMLInputElement>(null);
  const { signOut, dialog } = useSignOut(onSignedOut, (e) => setError(errorText(e)));
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await rpc({ type: 'unlock', password: pw });
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
      if ((err as { code?: string }).code === 'wrong_password') {
        // Say "no" the way a lock does, and leave the field ready for another try.
        setShaking(true);
        requestAnimationFrame(() => pwRef.current?.select());
      }
    }
  }
  const email = state.email ?? '';
  return (
    <Shell>
      <Step
        top={email ? <ItemAvatar name={email} size={48} className="!rounded-full" /> : <BigTile />}
        title={t.unlockTitle}
        body={
          <>
            {email && <span className="block truncate">{email}</span>}
            <span className="mt-1 block text-fg-subtle">{t.sloganRemember}</span>
          </>
        }
        shaking={shaking}
        onShakeEnd={() => setShaking(false)}
        footer={
          <button type="button" className={linkClass} onClick={() => void signOut()}>
            {t.signOut}
          </button>
        }
      >
        <form onSubmit={submit} className="space-y-3">
          {state.offline && <Notice tone="offline">{t.offline}</Notice>}
          <Field label={t.masterPassword}>
            {(id) => <PasswordInput ref={pwRef} id={id} autoFocus autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} showLabel={t.show} hideLabel={t.hide} />}
          </Field>
          {error && <Notice onDismiss={() => setError(null)} dismissLabel={t.dismiss}>{error}</Notice>}
          <Button type="submit" className="w-full" disabled={busy || !pw}>
            {busy && <Spinner size={15} />}
            {busy ? t.unlocking : t.unlock}
          </Button>
        </form>
      </Step>
      {dialog}
    </Shell>
  );
}
