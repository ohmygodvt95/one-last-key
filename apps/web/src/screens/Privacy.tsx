import { ArrowLeft } from 'lucide-react';
import { Preferences } from '../components/Preferences';
import { LogoTile } from '../components/ui';
import { useT } from '../i18n';
import { CONTACT_PATH } from '../links';

export const PRIVACY_PATH = '/privacy';

/** `analytics`: the server loads Google Tag Manager (GTM_ID), so the page says so. */
export function Privacy({ analytics = false }: { analytics?: boolean }) {
  const t = useT();
  const P = t.privacy;
  return (
    <div className="min-h-full bg-surface-raised text-fg">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
        <a href="/" className="flex items-center gap-2 font-semibold">
          <LogoTile size={28} />
          {t.appName}
        </a>
        <Preferences />
      </header>
      <main className="mx-auto max-w-3xl px-4 pt-6 pb-20 sm:px-6">
        <a href="/" className="inline-flex items-center gap-1 text-sm text-fg-subtle hover:text-fg">
          <ArrowLeft size={15} /> {P.back}
        </a>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">{P.title}</h1>
        <div className="mt-8 space-y-7">
          {[...P.sections, ...(analytics ? [P.analytics] : [])].map((s) => (
            <section key={s.title}>
              <h2 className="font-semibold">{s.title}</h2>
              <p className="mt-1.5 leading-relaxed text-fg-muted">{s.body}</p>
            </section>
          ))}
        </div>
        <a href={CONTACT_PATH} target="_blank" rel="noopener noreferrer" className="mt-10 inline-block font-medium underline underline-offset-4 hover:text-fg">
          {t.landing.contact}
        </a>
      </main>
    </div>
  );
}
