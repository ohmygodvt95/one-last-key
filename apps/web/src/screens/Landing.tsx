import {
  ArrowRight,
  Check,
  ChevronDown,
  Download,
  FileUp,
  Gauge,
  HardDriveDownload,
  KeyRound,
  Keyboard,
  Layers,
  Lock,
  MousePointerClick,
  PlusCircle,
  Server,
  ShieldCheck,
  Timer,
  TriangleAlert,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { SIGNIN_PATH } from '../boot/hint';
import { Preferences } from '../components/Preferences';
import { ItemAvatar, Kbd, Logo, LogoTile, cx } from '../components/ui';
import { useT } from '../i18n';
import { EXTENSION_URL, INSTALL_COMMAND, SOURCE_URL } from '../links';

/*
 * This page is also rendered to plain HTML when the app is built (prerender.tsx) and is what a
 * visitor sees before any script has run. So it must render the same thing every time: no state,
 * no effects, nothing read from the browser while rendering. The only thing that may differ once
 * the app is running is the "free" line, whose space is reserved.
 */

const FEATURE_ICONS = [Layers, MousePointerClick, PlusCircle, KeyRound, Timer, Gauge, FileUp, Keyboard, HardDriveDownload];

type OnLogin = (viaGoogle: boolean) => void;

/**
 * A sign-in button. It is a real form that GETs /signin, so it works before the app has loaded
 * (the app starts the sign-in when it boots there); once the app is running it signs in directly.
 * `plain` asks for Keycloak's own form, which accounts made with `mp add-user` need.
 */
function SignIn({ onLogin, plain = false, className, children }: { onLogin?: OnLogin; plain?: boolean; className: string; children: ReactNode }) {
  return (
    <form
      action={SIGNIN_PATH}
      method="get"
      className="contents"
      onSubmit={(e) => {
        if (!onLogin) return;
        e.preventDefault();
        onLogin(!plain);
      }}
    >
      {plain && <input type="hidden" name="form" value="1" />}
      <button type="submit" className={cx('inline-flex items-center justify-center gap-2.5 rounded-control font-medium transition focus-ring', className)}>
        {children}
      </button>
    </form>
  );
}

function BrowserBar({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 border-b border-border px-4 py-3">
      <span className="size-2.5 rounded-full bg-border" />
      <span className="size-2.5 rounded-full bg-border" />
      <span className="size-2.5 rounded-full bg-border" />
      <div className="ml-3 flex h-6 min-w-0 flex-1 items-center gap-1.5 rounded-md bg-surface-sunken px-2 text-2xs text-fg-subtle">
        <Lock size={11} className="shrink-0" /> <span className="truncate">{children}</span>
      </div>
    </div>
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
        <BrowserBar>onelastkey.com</BrowserBar>
        <ul className="divide-y divide-border">
          {rows.map((r, i) => (
            <li key={r.name} className={`flex items-center gap-3 px-4 py-3 ${i === 2 ? 'bg-accent-soft' : ''}`}>
              <ItemAvatar name={r.name} size={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{r.name}</div>
                <div className="truncate text-xs text-fg-subtle">{r.user}</div>
              </div>
              {r.totp ? (
                <span className="rounded-md bg-surface-raised px-2 py-1 font-mono text-xs tracking-widest text-accent-text ring-1 ring-accent-border">482 913</span>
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

/** The extension at work: a sign-in field with the key icon and the menu open under it. */
function ExtensionPreview() {
  const t = useT();
  const L = t.landing;
  return (
    <div role="img" aria-label={L.extPreview} className="relative mx-auto w-full max-w-md select-none">
      <div className="overflow-hidden rounded-dialog border border-border bg-surface shadow-overlay">
        <BrowserBar>github.com/login</BrowserBar>
        <div className="space-y-3 px-6 pt-6 pb-7">
          <div className="h-2.5 w-24 rounded-full bg-border" />
          <div className="flex h-10 items-center rounded-control border border-border-strong bg-surface-raised pr-2.5 pl-3 text-sm text-fg-subtle ring-2 ring-ring/40">
            <span className="min-w-0 flex-1 truncate">{t.username}</span>
            <LogoTile size={18} tone="dark" />
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-surface-raised shadow-raised">
            <div className="flex h-10 items-center gap-2 border-b border-border px-3">
              <LogoTile size={18} />
              <span className="text-ui font-medium text-fg-muted">github.com</span>
            </div>
            <div className="p-1.5">
              <p className="px-2 pt-1 pb-1.5 text-2xs font-medium tracking-wide text-fg-subtle uppercase">{L.extSite}</p>
              {[
                { name: 'GitHub', user: 'an-nguyen', active: true },
                { name: 'GitHub', user: 'an.work@example.com', active: false },
              ].map((r) => (
                <div key={r.user} className={cx('flex items-center gap-3 rounded-control px-2 py-2', r.active && 'bg-accent-soft')}>
                  <ItemAvatar name={r.name} seed={r.user} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{r.name}</div>
                    <div className="truncate text-xs text-fg-subtle">{r.user}</div>
                  </div>
                  {r.active && (
                    <span className="flex items-center gap-1.5 text-2xs text-fg-subtle">
                      {L.extFill} <Kbd>↵</Kbd>
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** What exists where: readable on the device, noise on the server. */
function CipherPicture() {
  const L = useT().landing;
  return (
    <div aria-hidden="true" className="mx-auto mt-12 grid max-w-3xl items-stretch gap-3 select-none sm:grid-cols-[1fr_auto_1fr]">
      <div className="rounded-2xl border border-border bg-surface-raised p-4">
        <p className="text-2xs font-medium tracking-wide text-fg-subtle uppercase">{L.onDevice}</p>
        <div className="mt-3 flex items-center gap-3">
          <ItemAvatar name="Gmail" size={32} />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">an.nguyen@gmail.com</div>
            <div className="truncate font-mono text-xs text-fg-muted">k7#Vq9!mZ2@pLx4</div>
          </div>
        </div>
      </div>
      <div className="grid place-items-center">
        <span className="grid size-10 place-items-center rounded-full bg-accent-soft text-accent-text ring-1 ring-accent-border">
          <Lock size={17} />
        </span>
      </div>
      <div className="rounded-2xl border border-border bg-surface-raised p-4">
        <p className="text-2xs font-medium tracking-wide text-fg-subtle uppercase">{L.onServer}</p>
        <p className="mt-3 font-mono text-xs leading-relaxed break-all text-fg-subtle">v1.Qm9vZ2xlLmNvbQ.x7Kp2Zq9a1RfT0c3VnE4bWJ6ZGh1eUxwNnM4d0FqS2k5</p>
      </div>
    </div>
  );
}

const section = 'mx-auto max-w-6xl px-4 sm:px-6';
const h2 = 'mx-auto max-w-2xl text-center text-3xl font-bold tracking-tight text-balance';
const lead = 'mx-auto mt-4 max-w-2xl text-center text-lg leading-relaxed text-fg-muted text-pretty';

/** `googleLogin` is null until the server's configuration is known (always, in the static HTML). */
export function Landing({ googleLogin = null, onLogin }: { googleLogin?: boolean | null; onLogin?: OnLogin }) {
  const t = useT();
  const L = t.landing;
  const anchors = [
    ['#features', L.nav.features],
    ['#security', L.nav.security],
    ['#extension', L.nav.extension],
    ['#self-host', L.nav.selfHost],
  ] as const;
  // Reserved whether or not there is anything to say, so nothing moves when the answer arrives.
  const free = (className: string) => <p className={cx('min-h-10 text-sm sm:min-h-5', className)}>{googleLogin ? L.free : ''}</p>;
  return (
    <div className="relative min-h-full overflow-x-hidden bg-surface-raised text-fg">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[36rem] bg-[radial-gradient(60rem_28rem_at_50%_-8rem,var(--olk-accent-soft),transparent)]" />

      <header className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Logo size={30} name={t.appName} />
        <nav aria-label={L.navLabel} className="hidden items-center gap-1 text-sm text-fg-muted md:flex">
          {anchors.map(([href, label]) => (
            <a key={href} href={href} className="rounded-control px-3 py-1.5 hover:bg-surface-hover hover:text-fg focus-ring">
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <Preferences />
          <SignIn plain onLogin={onLogin} className="h-9 bg-primary px-3.5 text-sm text-on-primary hover:bg-primary-hover">
            {t.signIn}
          </SignIn>
        </div>
      </header>

      <main className="relative">
        <noscript>
          <p className="mx-auto max-w-3xl px-4 pt-2 text-center text-sm text-fg-muted sm:px-6">{L.noScript}</p>
        </noscript>

        <section className={cx(section, 'grid items-center gap-14 pt-10 pb-16 lg:grid-cols-[1.1fr_1fr] lg:pt-20 lg:pb-24')}>
          <div className="text-center lg:text-left">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-accent-border bg-accent-soft px-3 py-1 text-xs font-medium text-accent-text">
              <ShieldCheck size={13} /> {L.eyebrow}
            </p>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">{L.title}</h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-fg-muted lg:mx-0">{L.lead}</p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <SignIn onLogin={onLogin} className="h-12 bg-primary px-6 text-md text-on-primary shadow-raised hover:bg-primary-hover">
                {t.signIn}
                <ArrowRight size={17} />
              </SignIn>
              <a href={EXTENSION_URL} className="inline-flex h-12 items-center gap-2 rounded-control px-4 text-md font-medium text-fg-muted hover:bg-surface-hover hover:text-fg focus-ring">
                <Download size={17} /> {L.getExtension}
              </a>
            </div>
            {free('mt-4 text-fg-subtle')}
          </div>
          <VaultPreview />
        </section>

        <section className="border-y border-border bg-surface-sunken">
          <ul className={cx(section, 'grid gap-x-8 gap-y-3 py-6 text-sm text-fg-muted sm:grid-cols-2 lg:grid-cols-4')}>
            {L.facts.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check size={16} className="mt-0.5 shrink-0 text-success-text" /> {f}
              </li>
            ))}
          </ul>
        </section>

        <section id="features" className="scroll-mt-6 py-20">
          <div className={section}>
            <h2 className={h2}>{L.featuresTitle}</h2>
            <p className={lead}>{L.featuresLead}</p>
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

        <section id="security" className="scroll-mt-6 border-y border-border bg-surface-sunken py-20">
          <div className={section}>
            <h2 className={h2}>{L.howTitle}</h2>
            <p className={lead}>{L.howLead}</p>
            <ol className="mt-12 grid gap-4 md:grid-cols-3">
              {L.how.map((h, i) => (
                <li key={h.title} className="rounded-2xl border border-border bg-surface-raised p-6">
                  <span className="grid size-8 place-items-center rounded-full bg-accent text-sm font-semibold text-on-accent">{i + 1}</span>
                  <h3 className="mt-4 font-semibold">{h.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{h.body}</p>
                </li>
              ))}
            </ol>
            <CipherPicture />

            <div className="mx-auto mt-10 flex max-w-3xl gap-4 rounded-2xl border border-warning-border bg-warning-soft p-5 text-warning-text">
              <TriangleAlert className="mt-0.5 shrink-0 text-warning-text" size={20} />
              <div>
                <h3 className="font-semibold">{L.warningTitle}</h3>
                <p className="mt-1 text-sm leading-relaxed">{L.warning}</p>
              </div>
            </div>
          </div>
        </section>

        <section id="extension" className="scroll-mt-6 py-20">
          <div className={cx(section, 'grid items-center gap-12 lg:grid-cols-2')}>
            <div>
              <h2 className="text-3xl font-bold tracking-tight text-balance">{L.extTitle}</h2>
              <p className="mt-4 text-lg leading-relaxed text-fg-muted">{L.extLead}</p>
              <ul className="mt-6 space-y-3 text-fg-muted">
                {L.extPoints.map((p) => (
                  <li key={p} className="flex items-start gap-3">
                    <Check size={18} className="mt-0.5 shrink-0 text-success-text" /> {p}
                  </li>
                ))}
              </ul>
              <a
                href={EXTENSION_URL}
                className="mt-8 inline-flex h-11 items-center gap-2 rounded-control border border-border-strong bg-surface-raised px-4 font-medium text-fg shadow-raised hover:bg-surface-hover focus-ring"
              >
                <Download size={17} /> {L.getExtension}
              </a>
            </div>
            <ExtensionPreview />
          </div>
        </section>

        <section id="self-host" className="scroll-mt-6 border-y border-border bg-surface-sunken py-20">
          <div className={cx(section, 'grid items-center gap-12 lg:grid-cols-2')}>
            <div>
              <p className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-text">
                <Server size={15} /> {L.nav.selfHost}
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-balance">{L.selfTitle}</h2>
              <p className="mt-4 text-lg leading-relaxed text-fg-muted">{L.selfLead}</p>
              <ul className="mt-6 space-y-3 text-fg-muted">
                {L.selfPoints.map((p) => (
                  <li key={p} className="flex items-start gap-3">
                    <Check size={18} className="mt-0.5 shrink-0 text-success-text" /> {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className="min-w-0 overflow-hidden rounded-dialog border border-border bg-surface-inverse text-fg-inverse shadow-overlay">
              <div className="flex items-center gap-1.5 px-4 py-3 opacity-40">
                <span className="size-2.5 rounded-full bg-current" />
                <span className="size-2.5 rounded-full bg-current" />
                <span className="size-2.5 rounded-full bg-current" />
              </div>
              <pre className="px-5 pb-6 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap">
                <code>
                  <span className="opacity-50">$ </span>
                  {INSTALL_COMMAND}
                  {'\n'}
                  <span className="opacity-50">$ </span>sudo mp update
                </code>
              </pre>
            </div>
          </div>
        </section>

        <section className="py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className={h2}>{L.faqTitle}</h2>
            <div className="mt-10 divide-y divide-border rounded-2xl border border-border">
              {L.faq.map((f) => (
                <details key={f.q} className="group px-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium focus-ring [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <ChevronDown size={18} className="shrink-0 text-fg-subtle transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="pb-5 leading-relaxed text-fg-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="px-4 pb-20 sm:px-6">
          <div className="mx-auto max-w-4xl rounded-3xl border border-border bg-surface-sunken px-6 py-12 text-center">
            <LogoTile size={64} className="mx-auto block" />
            <h2 className="mt-6 text-2xl font-bold tracking-tight sm:text-3xl">{L.ctaTitle}</h2>
            <p className="mt-2 text-fg-muted">{L.ctaLead}</p>
            <div className="mt-7 flex justify-center">
              <SignIn onLogin={onLogin} className="h-12 bg-primary px-6 text-md text-on-primary shadow-raised hover:bg-primary-hover">
                {t.signIn}
                <ArrowRight size={17} />
              </SignIn>
            </div>
            {free('mt-4 text-fg-subtle')}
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
