import { ArrowRight, Download, FileUp, Gauge, KeyRound, Lock, MousePointerClick, PlusCircle, ShieldCheck, Timer, TriangleAlert } from 'lucide-react';
import { Preferences } from '../components/Preferences';
import { ItemAvatar, Logo, LogoMark, LogoTile } from '../components/ui';
import { useT } from '../i18n';

const EXTENSION_URL = 'https://github.com/ohmygodvt95/my-password/releases/latest';
const SOURCE_URL = 'https://github.com/ohmygodvt95/my-password';
const FEATURE_ICONS = [MousePointerClick, PlusCircle, KeyRound, Timer, Gauge, FileUp];

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-[18px]" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function SignInButton({ googleLogin, onLogin, size = 'lg', onAccent = false }: { googleLogin: boolean; onLogin: (viaGoogle: boolean) => void; size?: 'sm' | 'lg'; onAccent?: boolean }) {
  const t = useT();
  const base =
    'inline-flex items-center justify-center gap-2.5 rounded-control font-medium transition focus-ring';
  if (size === 'sm') {
    return (
      // Plain sign-in: Keycloak's form, which also offers Google — accounts made with `mp add-user` need it.
      <button onClick={() => onLogin(false)} className={`${base} h-9 bg-primary px-3.5 text-sm text-on-primary hover:bg-primary-hover`}>
        {t.signIn}
      </button>
    );
  }
  return googleLogin ? (
    <button
      onClick={() => onLogin(true)}
      className={`${base} h-12 border border-border-strong bg-surface-raised px-5 text-md text-fg shadow-raised hover:bg-surface-hover`}
    >
      <GoogleMark />
      {t.signInGoogle}
    </button>
  ) : (
    <button
      onClick={() => onLogin(false)}
      className={`${base} h-12 px-5 text-md shadow-raised ${onAccent ? 'bg-brand-gold text-brand-ink hover:brightness-110' : 'bg-primary text-on-primary hover:bg-primary-hover'}`}
    >
      {t.signIn}
      <ArrowRight size={17} />
    </button>
  );
}

/** A static picture of the vault, drawn with markup so the page loads nothing external. */
function VaultPreview() {
  const t = useT();
  const rows = [
    { name: 'Gmail', user: 'an.nguyen@gmail.com' },
    { name: 'Vietcombank', user: 'annguyen' },
    { name: 'GitHub', user: 'an-nguyen', totp: true },
    { name: 'Shopee', user: '0912 345 678' },
  ];
  return (
    <div role="img" aria-label={t.landing.vaultPreview} className="relative mx-auto w-full max-w-md select-none">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-accent/20 blur-2xl" />
      <div className="overflow-hidden rounded-dialog border border-border bg-surface-raised shadow-overlay">
        <div className="flex items-center gap-1.5 border-b border-border px-4 py-3">
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
          <div className="ml-3 flex h-6 flex-1 items-center gap-1.5 rounded-md bg-surface-sunken px-2 text-2xs text-fg-subtle">
            <Lock size={11} /> onelastkey.com
          </div>
        </div>
        <ul className="divide-y divide-border">
          {rows.map((r, i) => (
            <li key={r.name} className={`flex items-center gap-3 px-4 py-3 ${i === 2 ? 'bg-accent-soft' : ''}`}>
              <ItemAvatar name={r.name} size={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{r.name}</div>
                <div className="truncate text-xs text-fg-subtle">{r.user}</div>
              </div>
              {r.totp ? (
                <span className="rounded-md bg-surface-raised px-2 py-1 font-mono text-xs tracking-widest text-accent-text ring-1 ring-accent-border">
                  482 913
                </span>
              ) : (
                <span className="font-mono text-xs tracking-wider text-fg-subtle">••••••••</span>
              )}
            </li>
          ))}
        </ul>
        <div className="border-t border-border bg-surface-sunken px-4 py-3">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-raised px-3 py-2">
            <span className="truncate font-mono text-xs text-fg-muted">k7#Vq9!mZ2@pLx4&amp;Rw8t</span>
            <span className="flex gap-0.5">
              {[0, 1, 2, 3].map((n) => (
                <span key={n} className="h-1.5 w-4 rounded-full bg-success" />
              ))}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Landing({ googleLogin, onLogin }: { googleLogin: boolean; onLogin: (viaGoogle: boolean) => void }) {
  const t = useT();
  const L = t.landing;
  return (
    <div className="min-h-full overflow-x-hidden bg-surface-raised text-fg">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[36rem] bg-[radial-gradient(60rem_28rem_at_50%_-8rem,var(--olk-accent-soft),transparent)]" />

      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Logo size={28} name={t.appName} />
        <div className="flex items-center gap-1 sm:gap-2">
          <Preferences />
          <SignInButton googleLogin={googleLogin} onLogin={onLogin} size="sm" />
        </div>
      </header>

      <main className="relative">
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-4 pt-10 pb-20 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-20 lg:pb-28">
          <div className="text-center lg:text-left">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-accent-border bg-accent-soft px-3 py-1 text-xs font-medium text-accent-text">
              <ShieldCheck size={13} /> {L.eyebrow}
            </p>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">{L.title}</h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-fg-muted lg:mx-0">{L.lead}</p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <SignInButton googleLogin={googleLogin} onLogin={onLogin} />
              <a
                href={EXTENSION_URL}
                className="inline-flex h-12 items-center gap-2 rounded-control px-4 text-md font-medium text-fg-muted hover:bg-surface-hover hover:text-fg focus-ring"
              >
                <Download size={17} /> {L.getExtension}
              </a>
            </div>
            {googleLogin && <p className="mt-4 text-sm text-fg-subtle">{L.free}</p>}
          </div>
          <VaultPreview />
        </section>

        <section className="border-t border-border bg-surface-sunken py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="mx-auto max-w-2xl text-center text-3xl font-bold tracking-tight text-balance">{L.featuresTitle}</h2>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {L.features.map((f, i) => {
                const Icon = FEATURE_ICONS[i] ?? ShieldCheck;
                return (
                  <div key={f.title} className="rounded-2xl border border-border bg-surface-raised p-6">
                    <div className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-text">
                      <Icon size={20} />
                    </div>
                    <h3 className="mt-4 font-semibold">{f.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{f.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="mx-auto max-w-2xl text-center text-3xl font-bold tracking-tight text-balance">{L.howTitle}</h2>
            <ol className="mt-12 grid gap-6 md:grid-cols-3">
              {L.how.map((h, i) => (
                <li key={h.title} className="relative rounded-2xl p-6 ring-1 ring-border">
                  <span className="grid size-8 place-items-center rounded-full bg-accent text-sm font-semibold text-on-accent">{i + 1}</span>
                  <h3 className="mt-4 font-semibold">{h.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{h.body}</p>
                  {i === 2 && (
                    <p aria-hidden="true" className="mt-4 truncate rounded-lg bg-surface-sunken px-3 py-2 font-mono text-2xs text-fg-subtle">
                      v1.Qm9vZ2xlLm…x7Kp2Zq9a1R
                    </p>
                  )}
                </li>
              ))}
            </ol>

            <div className="mx-auto mt-10 flex max-w-3xl gap-4 rounded-2xl border border-warning-border bg-warning-soft p-5 text-warning-text">
              <TriangleAlert className="mt-0.5 shrink-0 text-warning-text" size={20} />
              <div>
                <h3 className="font-semibold">{L.warningTitle}</h3>
                <p className="mt-1 text-sm leading-relaxed">{L.warning}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="px-4 pb-20 sm:px-6">
          <div className="relative mx-auto max-w-4xl overflow-hidden rounded-3xl border border-border bg-brand-ink px-6 py-12 text-center text-white shadow-overlay">
            <LogoMark size={220} className="pointer-events-none absolute -right-10 -bottom-16 rotate-12 text-brand-gold opacity-10" />
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{L.ctaTitle}</h2>
            {googleLogin && <p className="mt-2 text-white/70">{L.free}</p>}
            <div className="relative mt-7 flex justify-center">
              <SignInButton googleLogin={googleLogin} onLogin={onLogin} onAccent />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-fg-subtle sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <LogoTile size={20} /> {t.appName}
          </div>
          <nav className="flex gap-5">
            <a href="/privacy" className="hover:text-fg">
              {L.terms}
            </a>
            <a href={SOURCE_URL} className="hover:text-fg">
              {L.source}
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
