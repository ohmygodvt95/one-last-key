import { ArrowDown, ArrowRight, Check, ChevronDown, CreditCard, Infinity as InfinityIcon, KeyRound, Lock, LogIn, MousePointerClick, Play, Puzzle, ShieldCheck, Timer, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { SIGNIN_PATH } from '../boot/hint';
import { Preferences } from '../components/Preferences';
import { ItemAvatar, Logo, LogoTile, cx } from '../components/ui';
import { useT } from '../i18n';
import { CONTACT_PATH, EXTENSION_URL, SOURCE_URL, VIDEO_EMBED, VIDEO_URL } from '../links';
import shotSizes from './shots/shots.json';

/** GitHub's mark, inline (lucide has no brand icons). */
function GitHubMark({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true" className="shrink-0">
      <path d="M12 .3a12 12 0 0 0-3.8 23.38c.6.12.83-.26.83-.57L9 21.07c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.08-.74.09-.73.09-.73 1.2.09 1.83 1.24 1.83 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.31.76-1.6-2.67-.31-5.47-1.34-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.14-.3-.54-1.52.1-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.64 1.66.24 2.88.12 3.18a4.65 4.65 0 0 1 1.23 3.22c0 4.61-2.8 5.62-5.48 5.92.42.36.81 1.1.81 2.22l-.01 3.29c0 .31.2.69.82.57A12 12 0 0 0 12 .3" />
    </svg>
  );
}

/** The Chrome Web Store's own logo (public/chrome-web-store.svg), served from this site. */
function StoreLogo({ size }: { size: number }) {
  return <img src="/chrome-web-store.svg" alt="" width={size} height={size} className="shrink-0" />;
}

/**
 * "Available in the Chrome Web Store", as a link to the extension's page there. `compact` is the
 * header's version, from `sm` up (on a phone the hero's badge is right below): the logo, and the store's name where the section links leave room for it.
 */
function StoreBadge({ compact = false }: { compact?: boolean }) {
  const L = useT().landing;
  const common = 'items-center rounded-control border border-border-strong bg-surface-raised text-left text-fg shadow-raised hover:bg-surface-hover focus-ring';
  if (compact)
    return (
      <a href={EXTENSION_URL} target="_blank" rel="noopener noreferrer" aria-label={`${L.store.top} ${L.store.name}`} className={cx(common, 'hidden h-9 gap-2 px-3 text-sm font-medium sm:inline-flex')}>
        <StoreLogo size={20} />
        <span className="hidden sm:inline xl:hidden 2xl:inline">{L.store.name}</span>
      </a>
    );
  return (
    <a href={EXTENSION_URL} target="_blank" rel="noopener noreferrer" aria-label={`${L.store.top} ${L.store.name}`} className={cx(common, 'inline-flex h-14 gap-3 px-4')}>
      <StoreLogo size={32} />
      <span className="flex flex-col leading-tight">
        <span className="text-xs text-fg-muted">{L.store.top}</span>
        <span className="text-md font-semibold">{L.store.name}</span>
      </span>
    </a>
  );
}

/**
 * The introduction video. Before the app has loaded it is a link to YouTube; once it is running, a
 * click plays it in place. Nothing of YouTube loads until then: the picture is ours (public/video-poster.webp).
 * The iframe sends YouTube this site's origin as the referrer (the page itself sends none), which its player needs.
 */
function PromoVideo() {
  const L = useT().landing;
  const [playing, setPlaying] = useState(false);
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl border border-border bg-black shadow-overlay">
      {playing ? (
        <iframe
          src={VIDEO_EMBED}
          title={L.videoTitle}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 size-full"
        />
      ) : (
        <a
          href={VIDEO_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={L.videoPlay}
          onClick={(e) => {
            e.preventDefault();
            setPlaying(true);
          }}
          className="group absolute inset-0 block focus-ring"
        >
          <img src="/video-poster.webp" alt="" width={1280} height={720} loading="lazy" className="size-full object-cover" />
          <span className="absolute inset-0 grid place-items-center bg-black/10 transition group-hover:bg-black/0">
            <span className="grid size-20 place-items-center rounded-full bg-primary text-on-primary shadow-overlay transition-transform group-hover:scale-105">
              <Play size={30} className="ml-1" fill="currentColor" />
            </span>
          </span>
        </a>
      )}
    </div>
  );
}

/*
 * This page is also rendered to plain HTML when the app is built (prerender.tsx) and is what a
 * visitor sees before any script has run. So it must render the same thing every time: no state,
 * no effects, nothing read from the browser while rendering, and no animation that starts when
 * the page is mounted (it would play again when the app takes over): motion here is tied to the
 * scroll position or to the pointer (index.css, "Landing page"). The only thing that may differ
 * once the app is running is the Google point of the "Free" section, on a server without Google
 * sign-in; its box has a fixed minimum height so nothing moves.
 */

type OnLogin = (viaGoogle: boolean) => void;

/**
 * A sign-in button. It is a real form that GETs /signin, so it works before the app has loaded
 * (the app starts the sign-in when it boots there); once the app is running it signs in directly.
 * `plain` asks for Keycloak's own form, which accounts with a password of their own need.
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

/*
 * Screenshots of the real app, made by `pnpm screenshots` (e2e/screenshots): for each name a light
 * and a dark picture, each as AVIF and WebP at 1x and 2x, and their CSS size in shots.json.
 */
type ShotName = keyof typeof shotSizes;
const shotFiles = import.meta.glob<string>('./shots/*.{avif,webp}', { eager: true, query: '?url', import: 'default' });
const shotUrl = (name: ShotName, scheme: 'light' | 'dark', scale: 1 | 2, ext: 'avif' | 'webp') => shotFiles[`./shots/${name}-${scheme}@${scale}x.${ext}`]!;

/**
 * One screenshot. Both colour schemes are in the markup and the theme shows one (CSS only, like
 * the logo), so it is right before any script runs. Width and height are always given: nothing
 * moves when the picture arrives. `sizes` is the width it is laid out at, for choosing 1x or 2x.
 */
function Shot({ name, alt, sizes, eager = false, className }: { name: ShotName; alt: string; sizes: string; eager?: boolean; className?: string }) {
  const { width, height } = shotSizes[name];
  return (
    <>
      {(['light', 'dark'] as const).map((scheme) => {
        const set = (ext: 'avif' | 'webp') => `${shotUrl(name, scheme, 1, ext)} ${width}w, ${shotUrl(name, scheme, 2, ext)} ${width * 2}w`;
        return (
          <picture key={scheme} className={`olk-shot-${scheme}`}>
            <source type="image/avif" srcSet={set('avif')} sizes={sizes} />
            <img
              src={shotUrl(name, scheme, 1, 'webp')}
              srcSet={set('webp')}
              sizes={sizes}
              width={width}
              height={height}
              alt={alt}
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              draggable={false}
              className={cx('block h-auto w-full', className)}
            />
          </picture>
        );
      })}
    </>
  );
}

/** A browser window around a screenshot of a page. */
function Window({ url, children, className }: { url: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('overflow-hidden rounded-dialog border border-border bg-surface shadow-overlay', className)}>
      <div aria-hidden="true" className="flex items-center gap-1.5 border-b border-border bg-surface-raised px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-border-strong/60" />
        <span className="size-2.5 rounded-full bg-border-strong/60" />
        <span className="size-2.5 rounded-full bg-border-strong/60" />
        <div className="ml-3 flex h-6 min-w-0 flex-1 items-center gap-1.5 rounded-md bg-surface-sunken px-2 text-2xs text-fg-subtle sm:max-w-xs">
          <Lock size={11} className="shrink-0" /> <span className="truncate">{url}</span>
        </div>
      </div>
      {children}
    </div>
  );
}

/** What exists where: readable on the device, noise on the server. Drawn, not photographed. */
function CipherPicture() {
  const L = useT().landing;
  return (
    <div aria-hidden="true" className="mx-auto grid w-full max-w-md gap-3 select-none">
      <div className="rounded-2xl border border-border bg-surface-raised p-5 shadow-raised">
        <p className="text-2xs font-medium tracking-wide text-fg-subtle uppercase">{L.onDevice}</p>
        <div className="mt-3 flex items-center gap-3">
          <ItemAvatar name={L.cipherItem} size={36} />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{L.cipherItem}</div>
            <div className="truncate font-mono text-xs text-fg-muted">k7#Vq9!mZ2@pLx4&amp;Rw8t</div>
          </div>
        </div>
      </div>
      <div className="grid place-items-center">
        <span className="grid size-10 place-items-center rounded-full bg-accent-soft text-accent-text ring-1 ring-accent-border">
          <Lock size={17} />
        </span>
      </div>
      <div className="rounded-2xl border border-border bg-surface-sunken p-5">
        <p className="text-2xs font-medium tracking-wide text-fg-subtle uppercase">{L.onServer}</p>
        <p className="mt-3 font-mono text-xs leading-relaxed break-all text-fg-subtle">v1.TmdhbiBoYW5n.x7Kp2Zq9a1RfT0c3VnE4bWJ6ZGh1eUxwNnM4d0FqS2k5cUx6UGQzVm0</p>
      </div>
    </div>
  );
}

const section = 'mx-auto max-w-6xl px-4 sm:px-6';
const h2 = 'mx-auto max-w-3xl text-center text-3xl font-bold tracking-tight text-balance sm:text-4xl';
const lead = 'mx-auto mt-4 max-w-2xl text-center text-lg leading-relaxed text-fg-muted text-pretty';
const primary = 'h-12 bg-primary px-6 text-md text-on-primary shadow-raised hover:bg-primary-hover';
/** The width a screenshot is laid out at when it shares a row with text. */
const HALF = '(min-width: 1024px) 544px, calc(100vw - 2rem)';

const BENEFIT_ICONS = [KeyRound, MousePointerClick, Puzzle, ShieldCheck, Timer];
const FREE_ICONS = [CreditCard, LogIn, InfinityIcon];

/** `googleLogin` is null until the server's configuration is known (always, in the static HTML). */
export function Landing({ googleLogin = null, onLogin }: { googleLogin?: boolean | null; onLogin?: OnLogin }) {
  const t = useT();
  const L = t.landing;
  const anchors = [
    ['#video', L.nav.video],
    ['#features', L.nav.features],
    ['#how', L.nav.how],
    ['#extension', L.nav.extension],
    ['#security', L.nav.security],
    ['#free', L.nav.free],
  ] as const;
  const free = <p className="mt-4 text-sm text-fg-subtle">{L.free}</p>;
  const visuals = [
    <CipherPicture key="cipher" />,
    <Window key="autofill" url="hoamai.example" className="olk-lift">
      <Shot name="autofill" alt={L.shots.autofill} sizes={HALF} />
    </Window>,
    <div key="health" className="relative pb-10 sm:pr-10 sm:pb-16">
      <Window url="onelastkey.com" className="olk-lift">
        <Shot name="health" alt={L.shots.health} sizes={HALF} />
      </Window>
      <div className="olk-lift absolute right-0 bottom-0 w-[44%] max-w-56 overflow-hidden rounded-2xl border border-border shadow-overlay">
        <Shot name="generator" alt={L.shots.generator} sizes="(min-width: 640px) 224px, 44vw" />
      </div>
    </div>,
    <div key="authenticator" className="relative pb-10 sm:pl-10 sm:pb-16">
      <Window url="onelastkey.com" className="olk-lift">
        <Shot name="authenticator" alt={L.shots.authenticator} sizes={HALF} />
      </Window>
      <div className="olk-lift absolute bottom-0 left-0 w-[44%] max-w-56 overflow-hidden rounded-2xl border border-border shadow-overlay">
        <Shot name="codes" alt={L.shots.codes} sizes="(min-width: 640px) 224px, 44vw" />
      </div>
    </div>,
  ];
  return (
    <div className="relative min-h-full bg-surface-raised text-fg">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[44rem] bg-[radial-gradient(64rem_30rem_at_50%_-8rem,var(--olk-accent-soft),transparent)]" />

      <header className="sticky top-0 z-30 border-b border-border/60 bg-surface-raised/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="shrink-0 whitespace-nowrap">
            <Logo size={30} name={t.appName} />
          </div>
          {/* Nothing in the header wraps: the section links only show where all six languages fit on one line. */}
          <nav aria-label={L.navLabel} className="hidden items-center gap-0.5 text-sm whitespace-nowrap text-fg-muted xl:flex">
            {anchors.map(([href, label]) => (
              <a key={href} href={href} className="rounded-control px-2.5 py-1.5 hover:bg-surface-hover hover:text-fg focus-ring">
                {label}
              </a>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1 whitespace-nowrap sm:gap-2">
            <a
              href={SOURCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={L.source.cta}
              title={L.source.cta}
              className="hidden size-9 place-items-center rounded-control text-fg-muted hover:bg-surface-hover hover:text-fg focus-ring sm:grid"
            >
              <GitHubMark size={19} />
            </a>
            <StoreBadge compact />
            <Preferences />
            <SignIn plain onLogin={onLogin} className="h-9 bg-primary px-3.5 text-sm text-on-primary hover:bg-primary-hover">
              {t.signIn}
            </SignIn>
          </div>
        </div>
      </header>

      {/* Wide pictures are clipped here, below the header: a clipping box around the header would stop it sticking. */}
      <div className="overflow-x-hidden">
        <main className="relative">
          <noscript>
            <p className="mx-auto max-w-3xl px-4 pt-2 text-center text-sm text-fg-muted sm:px-6">{L.noScript}</p>
          </noscript>

          <section className={cx(section, 'pt-10 pb-20 text-center lg:pt-16 lg:pb-28')}>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-accent-border bg-accent-soft px-3 py-1 text-xs font-medium text-accent-text">
              <ShieldCheck size={13} /> {L.eyebrow}
            </p>
            <h1 className="mx-auto mt-5 max-w-4xl text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">{L.title}</h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-fg-muted text-pretty">{L.lead}</p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <SignIn onLogin={onLogin} className={primary}>
                {L.cta}
                <ArrowRight size={17} />
              </SignIn>
              <a href="#how" className="inline-flex h-12 items-center gap-2 rounded-control px-4 text-md font-medium text-fg-muted hover:bg-surface-hover hover:text-fg focus-ring">
                {L.seeHow} <ArrowDown size={17} />
              </a>
            </div>
            {free}
            <div className="mt-6 flex justify-center">
              <StoreBadge />
            </div>

            <div className="relative isolate mx-auto mt-12 max-w-5xl lg:mt-16">
              <div aria-hidden="true" className="absolute -inset-x-4 -inset-y-6 -z-10 rounded-[3rem] bg-accent/20 blur-3xl" />
              <Window url="onelastkey.com">
                <Shot name="vault" alt={L.shots.vault} eager sizes="(min-width: 1072px) 1022px, calc(100vw - 2rem)" />
              </Window>
              <div aria-hidden="true" className="olk-drift absolute -right-10 -bottom-14 hidden w-56 overflow-hidden rounded-2xl border border-border shadow-overlay xl:block">
                <Shot name="popup" alt="" sizes="224px" />
              </div>
            </div>
          </section>

          <section id="video" className="scroll-mt-16 border-t border-border py-20 lg:py-24">
            <div className="mx-auto max-w-4xl px-4 sm:px-6">
              <h2 className={h2}>{L.videoTitle}</h2>
              <div className="olk-reveal mt-10">
                <PromoVideo />
              </div>
              <p className="mt-4 text-center text-sm text-fg-subtle">{L.videoNote}</p>
            </div>
          </section>

          <section id="features" className="scroll-mt-16 border-t border-border py-20 lg:py-24">
            <div className={cx(section, 'space-y-20 lg:space-y-28')}>
              {L.benefits.map((b, i) => {
                const Icon = BENEFIT_ICONS[i]!;
                return (
                  <div key={b.title} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
                    <div className={cx('mx-auto max-w-xl lg:mx-0', i % 2 === 1 && 'lg:order-2')}>
                      <div className="grid size-11 place-items-center rounded-xl bg-accent-soft text-accent-text ring-1 ring-accent-border">
                        <Icon size={21} />
                      </div>
                      <h2 className="mt-5 text-3xl font-bold tracking-tight text-balance sm:text-4xl">{b.title}</h2>
                      <p className="mt-4 text-lg leading-relaxed text-fg-muted text-pretty">{b.body}</p>
                      {b.note && <p className="mt-3 text-sm text-fg-subtle">{b.note}</p>}
                    </div>
                    <div className="olk-reveal min-w-0">{visuals[i]}</div>
                  </div>
                );
              })}
            </div>
          </section>

          <section id="how" className="scroll-mt-16 border-y border-border bg-surface-sunken py-20">
            <div className={section}>
              <h2 className={h2}>{L.howTitle}</h2>
              <ol className="mt-12 grid gap-4 md:grid-cols-3">
                {L.how.map((h, i) => (
                  <li key={h.title} className="olk-reveal rounded-2xl border border-border bg-surface-raised p-6">
                    <span className="grid size-9 place-items-center rounded-full bg-accent text-sm font-semibold text-on-accent">{i + 1}</span>
                    <h3 className="mt-4 text-lg font-semibold">{h.title}</h3>
                    <p className="mt-1.5 leading-relaxed text-fg-muted">{h.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section id="extension" className="scroll-mt-16 py-20 lg:py-24">
            <div className={cx(section, 'grid items-center gap-12 lg:grid-cols-2 lg:gap-16')}>
              <div className="mx-auto max-w-xl lg:mx-0">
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
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-8 inline-flex h-11 items-center gap-2 rounded-control border border-border-strong bg-surface-raised px-4 font-medium text-fg shadow-raised hover:bg-surface-hover focus-ring"
                >
                  <StoreLogo size={20} /> {L.getExtension}
                </a>
              </div>
              <div className="olk-reveal relative isolate mx-auto w-full max-w-[22.5rem]">
                <div aria-hidden="true" className="absolute -inset-8 -z-10 rounded-[3rem] bg-accent/15 blur-3xl" />
                <div className="olk-lift overflow-hidden rounded-2xl border border-border shadow-overlay">
                  <Shot name="popup" alt={L.shots.popup} sizes="(min-width: 392px) 360px, calc(100vw - 2rem)" />
                </div>
              </div>
            </div>
          </section>

          <section id="security" className="scroll-mt-16 border-y border-border bg-surface-sunken py-20">
            <div className={section}>
              <h2 className={h2}>{L.securityTitle}</h2>
              <p className={lead}>{L.securityLead}</p>
              <ul className="mx-auto mt-10 grid max-w-4xl gap-3 text-sm text-fg-muted md:grid-cols-3">
                {L.facts.map((f) => (
                  <li key={f} className="flex items-start gap-2 rounded-xl border border-border bg-surface-raised px-4 py-3">
                    <Check size={16} className="mt-0.5 shrink-0 text-success-text" /> {f}
                  </li>
                ))}
              </ul>
              <div className="mx-auto mt-6 flex max-w-4xl gap-4 rounded-2xl border border-warning-border bg-warning-soft p-5 text-warning-text">
                <TriangleAlert className="mt-0.5 shrink-0 text-warning-text" size={20} />
                <div>
                  <h3 className="font-semibold">{L.warningTitle}</h3>
                  <p className="mt-1 text-sm leading-relaxed">{L.warning}</p>
                </div>
              </div>
              <div className="mx-auto mt-6 flex max-w-4xl flex-col gap-5 rounded-2xl border border-border bg-surface-raised p-6 sm:flex-row sm:items-center">
                <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-sunken text-fg ring-1 ring-border">
                  <GitHubMark size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold">{L.source.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-fg-muted">{L.source.body}</p>
                  <p className="mt-2 text-xs text-fg-subtle">{L.source.license}</p>
                </div>
                <a
                  href={SOURCE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-control border border-border-strong bg-surface-raised px-4 text-sm font-medium text-fg shadow-raised hover:bg-surface-hover focus-ring"
                >
                  <GitHubMark size={16} /> {L.source.cta}
                </a>
              </div>
            </div>
          </section>

          <section id="free" className="scroll-mt-16 py-20 lg:py-24">
            <div className={section}>
              <h2 className={h2}>{L.freeTitle}</h2>
              <p className={lead}>{L.freeLead}</p>
              <ul className="mt-12 grid gap-4 md:grid-cols-3">
                {L.freePoints.map((point, i) => {
                  const Icon = FREE_ICONS[i]!;
                  // Without Google there is no "use the account you have": say what is true instead.
                  const p = i === 1 && googleLogin === false ? L.freeNoGoogle : point;
                  return (
                    <li key={point.title} className="olk-reveal min-h-44 rounded-2xl border border-border bg-surface-raised p-6">
                      <div className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-text">
                        <Icon size={20} />
                      </div>
                      <h3 className="mt-4 text-lg font-semibold">{p.title}</h3>
                      <p className="mt-1.5 leading-relaxed text-fg-muted">{p.body}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          <section className="border-t border-border py-20">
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
            <div className="mx-auto max-w-4xl rounded-3xl border border-border bg-surface-sunken px-6 py-14 text-center">
              <LogoTile size={64} className="mx-auto block" />
              <h2 className="mt-6 text-3xl font-bold tracking-tight text-balance sm:text-4xl">{L.ctaTitle}</h2>
              <div className="mt-8 flex justify-center">
                <SignIn onLogin={onLogin} className={primary}>
                  {L.cta}
                  <ArrowRight size={17} />
                </SignIn>
              </div>
              {free}
            </div>
          </section>
        </main>

        <footer className="border-t border-border">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-fg-subtle sm:flex-row sm:px-6">
            <div className="flex items-center gap-2">
              <LogoTile size={20} /> {t.appName} · {L.ctaTitle}
            </div>
            <nav className="flex gap-5">
              <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className="hover:text-fg">
                {L.source.nav}
              </a>
              <a href="/privacy" className="hover:text-fg">
                {L.terms}
              </a>
              <a href={CONTACT_PATH} target="_blank" rel="noopener noreferrer" className="hover:text-fg">
                {L.contact}
              </a>
            </nav>
          </div>
        </footer>
      </div>
    </div>
  );
}
