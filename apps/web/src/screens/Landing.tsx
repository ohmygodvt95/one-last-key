import { ArrowRight, Download, FileUp, Gauge, KeyRound, Lock, MousePointerClick, PlusCircle, ShieldCheck, Timer, TriangleAlert } from 'lucide-react';
import { Preferences } from '../components/Preferences';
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
    'inline-flex items-center justify-center gap-2.5 rounded-xl font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500';
  if (size === 'sm') {
    return (
      // Plain sign-in: Keycloak's form, which also offers Google — accounts made with `mp add-user` need it.
      <button onClick={() => onLogin(false)} className={`${base} h-9 bg-accent-600 px-3.5 text-sm text-white hover:bg-accent-700`}>
        {t.signIn}
      </button>
    );
  }
  return googleLogin ? (
    <button
      onClick={() => onLogin(true)}
      className={`${base} h-12 border border-zinc-300 bg-white px-5 text-[15px] text-zinc-800 shadow-sm hover:border-zinc-400 hover:shadow dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-500`}
    >
      <GoogleMark />
      {t.signInGoogle}
    </button>
  ) : (
    <button
      onClick={() => onLogin(false)}
      className={`${base} h-12 px-5 text-[15px] shadow-sm ${onAccent ? 'bg-white text-accent-700 hover:bg-accent-50' : 'bg-accent-600 text-white hover:bg-accent-700'}`}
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
    { name: 'Gmail', user: 'an.nguyen@gmail.com', color: 'bg-red-500', letter: 'G' },
    { name: 'Vietcombank', user: 'annguyen', color: 'bg-emerald-600', letter: 'V' },
    { name: 'GitHub', user: 'an-nguyen', color: 'bg-zinc-800 dark:bg-zinc-600', letter: 'G', totp: true },
    { name: 'Shopee', user: '0912 345 678', color: 'bg-orange-500', letter: 'S' },
  ];
  return (
    <div role="img" aria-label={t.landing.vaultPreview} className="relative mx-auto w-full max-w-md select-none">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-accent-500/25 via-fuchsia-400/15 to-sky-400/20 blur-2xl dark:from-accent-500/30 dark:via-fuchsia-500/10 dark:to-sky-500/10" />
      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl shadow-zinc-900/5 dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-black/30">
        <div className="flex items-center gap-1.5 border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
          <span className="size-2.5 rounded-full bg-zinc-200 dark:bg-zinc-700" />
          <span className="size-2.5 rounded-full bg-zinc-200 dark:bg-zinc-700" />
          <span className="size-2.5 rounded-full bg-zinc-200 dark:bg-zinc-700" />
          <div className="ml-3 flex h-6 flex-1 items-center gap-1.5 rounded-md bg-zinc-100 px-2 text-[11px] text-zinc-400 dark:bg-zinc-800">
            <Lock size={11} /> onelastkey.com
          </div>
        </div>
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {rows.map((r, i) => (
            <li key={r.name} className={`flex items-center gap-3 px-4 py-3 ${i === 2 ? 'bg-accent-50/70 dark:bg-accent-500/10' : ''}`}>
              <span className={`grid size-9 shrink-0 place-items-center rounded-lg text-sm font-semibold text-white ${r.color}`}>{r.letter}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{r.name}</div>
                <div className="truncate text-xs text-zinc-500">{r.user}</div>
              </div>
              {r.totp ? (
                <span className="rounded-md bg-white px-2 py-1 font-mono text-xs tracking-widest text-accent-700 ring-1 ring-accent-200 dark:bg-zinc-950 dark:text-accent-100 dark:ring-accent-500/40">
                  482 913
                </span>
              ) : (
                <span className="font-mono text-xs tracking-wider text-zinc-300 dark:text-zinc-600">••••••••</span>
              )}
            </li>
          ))}
        </ul>
        <div className="border-t border-zinc-100 bg-zinc-50/80 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/40">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900">
            <span className="truncate font-mono text-xs text-zinc-700 dark:text-zinc-200">k7#Vq9!mZ2@pLx4&amp;Rw8t</span>
            <span className="flex gap-0.5">
              {[0, 1, 2, 3].map((n) => (
                <span key={n} className="h-1.5 w-4 rounded-full bg-emerald-500" />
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
    <div className="min-h-full overflow-x-hidden bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[36rem] bg-[radial-gradient(60rem_28rem_at_50%_-8rem,var(--color-accent-100),transparent)] dark:bg-[radial-gradient(60rem_28rem_at_50%_-8rem,oklch(0.3_0.12_277/0.45),transparent)]" />

      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2 font-semibold">
          <img src="/favicon.svg" alt="" className="size-7" />
          {t.appName}
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <Preferences />
          <SignInButton googleLogin={googleLogin} onLogin={onLogin} size="sm" />
        </div>
      </header>

      <main className="relative">
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-4 pt-10 pb-20 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-20 lg:pb-28">
          <div className="text-center lg:text-left">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-accent-200 bg-accent-50 px-3 py-1 text-xs font-medium text-accent-700 dark:border-accent-500/30 dark:bg-accent-500/10 dark:text-accent-100">
              <ShieldCheck size={13} /> {L.eyebrow}
            </p>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">{L.title}</h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-zinc-600 lg:mx-0 dark:text-zinc-400">{L.lead}</p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <SignInButton googleLogin={googleLogin} onLogin={onLogin} />
              <a
                href={EXTENSION_URL}
                className="inline-flex h-12 items-center gap-2 rounded-xl px-4 text-[15px] font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                <Download size={17} /> {L.getExtension}
              </a>
            </div>
            {googleLogin && <p className="mt-4 text-sm text-zinc-500">{L.free}</p>}
          </div>
          <VaultPreview />
        </section>

        <section className="border-t border-zinc-100 bg-zinc-50/60 py-20 dark:border-zinc-900 dark:bg-zinc-900/30">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="mx-auto max-w-2xl text-center text-3xl font-bold tracking-tight text-balance">{L.featuresTitle}</h2>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {L.features.map((f, i) => {
                const Icon = FEATURE_ICONS[i] ?? ShieldCheck;
                return (
                  <div key={f.title} className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
                    <div className="grid size-10 place-items-center rounded-xl bg-accent-50 text-accent-600 dark:bg-accent-500/15 dark:text-accent-100">
                      <Icon size={20} />
                    </div>
                    <h3 className="mt-4 font-semibold">{f.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{f.body}</p>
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
                <li key={h.title} className="relative rounded-2xl p-6 ring-1 ring-zinc-200 dark:ring-zinc-800">
                  <span className="grid size-8 place-items-center rounded-full bg-accent-600 text-sm font-semibold text-white">{i + 1}</span>
                  <h3 className="mt-4 font-semibold">{h.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{h.body}</p>
                  {i === 2 && (
                    <p aria-hidden="true" className="mt-4 truncate rounded-lg bg-zinc-100 px-3 py-2 font-mono text-[11px] text-zinc-500 dark:bg-zinc-900">
                      v1.Qm9vZ2xlLm…x7Kp2Zq9a1R
                    </p>
                  )}
                </li>
              ))}
            </ol>

            <div className="mx-auto mt-10 flex max-w-3xl gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
              <TriangleAlert className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" size={20} />
              <div>
                <h3 className="font-semibold">{L.warningTitle}</h3>
                <p className="mt-1 text-sm leading-relaxed">{L.warning}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="px-4 pb-20 sm:px-6">
          <div className="mx-auto max-w-4xl rounded-3xl bg-gradient-to-br from-accent-600 to-accent-700 px-6 py-12 text-center text-white shadow-xl shadow-accent-600/20">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{L.ctaTitle}</h2>
            {googleLogin && <p className="mt-2 text-accent-100">{L.free}</p>}
            <div className="mt-7 flex justify-center">
              <SignInButton googleLogin={googleLogin} onLogin={onLogin} onAccent />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-100 dark:border-zinc-900">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-zinc-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <img src="/favicon.svg" alt="" className="size-5" /> {t.appName}
          </div>
          <nav className="flex gap-5">
            <a href="/privacy" className="hover:text-zinc-800 dark:hover:text-zinc-200">
              {L.terms}
            </a>
            <a href={SOURCE_URL} className="hover:text-zinc-800 dark:hover:text-zinc-200">
              {L.source}
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
