import { ArrowLeft } from 'lucide-react';
import { Preferences } from '../components/Preferences';
import { useT } from '../i18n';

export const PRIVACY_PATH = '/privacy';

export function Privacy() {
  const t = useT();
  const P = t.privacy;
  return (
    <div className="min-h-full bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
        <a href="/" className="flex items-center gap-2 font-semibold">
          <img src="/favicon.svg" alt="" className="size-7" />
          {t.appName}
        </a>
        <Preferences />
      </header>
      <main className="mx-auto max-w-3xl px-4 pt-6 pb-20 sm:px-6">
        <a href="/" className="inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
          <ArrowLeft size={15} /> {P.back}
        </a>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">{P.title}</h1>
        <div className="mt-8 space-y-7">
          {P.sections.map((s) => (
            <section key={s.title}>
              <h2 className="font-semibold">{s.title}</h2>
              <p className="mt-1.5 leading-relaxed text-zinc-600 dark:text-zinc-400">{s.body}</p>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
