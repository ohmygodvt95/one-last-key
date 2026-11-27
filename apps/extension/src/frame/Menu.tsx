import { LogoTile } from '@my-password/ui';
import { IdCard, KeyRound, Lock, RefreshCw, Timer, TriangleAlert, WandSparkles, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FrameList } from '../background/content';
import { errorText, t } from '../i18n';
import { rpc } from '../shared/messages';
import { useVisibleGuard } from './useVisibleGuard';

/** Tells the content script how tall the menu is. */
export function useReportHeight(ref: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const send = () => window.parent.postMessage({ type: 'mp-resize', height: Math.ceil(el.getBoundingClientRect().height) }, '*');
    send();
    const ro = new ResizeObserver(send);
    ro.observe(el);
    return () => ro.disconnect();
  });
}

export function Menu({ frameId, token }: { frameId: number; token: string }) {
  const [data, setData] = useState<FrameList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [generated, setGenerated] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useReportHeight(ref);
  const armed = useVisibleGuard();

  useEffect(() => {
    rpc<FrameList>({ type: 'frame:list', frameId, token }).then(setData, (e) => setError(errorText(e)));
  }, [frameId, token]);

  const generate = async () => {
    try {
      setGenerated((await rpc<{ password: string }>({ type: 'frame:generate', frameId, token })).password);
    } catch (e) {
      setError(errorText(e));
    }
  };
  const close = () => void rpc({ type: 'frame:close', frameId, token }).catch(() => {});
  const fill = async (id: string, insecure: boolean) => {
    if (!armed) return;
    if (insecure && confirmId !== id) return setConfirmId(id);
    try {
      await rpc({ type: data?.mode === 'profile' ? 'frame:fillProfile' : data?.mode === 'otp' ? 'frame:fillOtp' : 'frame:fill', frameId, token, id });
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <div ref={ref} className="overflow-hidden rounded-xl bg-surface-raised text-sm">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <LogoTile size={16} />
        <span className="min-w-0 flex-1 truncate font-medium">{data?.host ?? t.appName}</span>
        <button aria-label="Đóng" className="rounded p-0.5 text-fg-subtle hover:text-fg" onClick={close}>
          <X size={14} />
        </button>
      </div>
      {error && <p className="px-3 py-2 text-danger-text">{error}</p>}
      {data?.mode === 'signup' && (
        <div className="border-b border-border px-3 py-2">
          {generated === null ? (
            <button disabled={!armed} className="flex w-full items-center gap-2 py-1 text-left font-medium text-accent-text hover:underline" onClick={() => void generate()}>
              <WandSparkles size={15} /> {t.generateStrong}
            </button>
          ) : (
            <div className="space-y-2">
              <div data-testid="inpage-generated" className="rounded-md bg-surface-sunken px-2 py-1.5 font-mono text-ui break-all">
                {generated}
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={!armed}
                  className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-on-primary hover:bg-primary-hover"
                  onClick={() => void rpc({ type: 'frame:useGenerated', frameId, token, password: generated }).catch((e) => setError(errorText(e)))}
                >
                  {t.useThis}
                </button>
                <button aria-label={t.regenerate} title={t.regenerate} className="rounded p-1 text-fg-subtle hover:bg-surface-hover" onClick={() => void generate()}>
                  <RefreshCw size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {data && data.status !== 'unlocked' && (
        <div className="flex items-start gap-2 px-3 py-3 text-fg-muted">
          <Lock size={15} className="mt-0.5 shrink-0" />
          <span>{data.status === 'locked' ? t.menuLocked : t.menuSignedOut}</span>
        </div>
      )}
      {data?.status === 'unlocked' && (
        <ul className="max-h-72 overflow-y-auto py-1">
          {data.items.length === 0 && <li className="px-3 py-2 text-fg-subtle">{data.mode === 'profile' ? t.noProfiles : data.mode === 'otp' ? t.noTotp : t.noMatches}</li>}
          {data.items.map((i) => (
            <li key={i.id}>
              <button
                disabled={!armed}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left disabled:cursor-default hover:bg-surface-hover focus:bg-surface-hover focus:outline-none"
                onClick={() => void fill(i.id, i.insecure)}
              >
                {data.mode === 'otp' ? <Timer size={15} className="shrink-0 text-accent-text" /> : data.mode === 'profile' ? <IdCard size={15} className="shrink-0 text-accent-text" /> : <KeyRound size={15} className="shrink-0 text-accent-text" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{i.name}</span>
                  <span className="block truncate text-xs text-fg-subtle">{i.username || '—'}</span>
                </span>
                {i.insecure && <TriangleAlert size={14} className="shrink-0 text-warning" aria-label={t.insecure} />}
              </button>
              {confirmId === i.id && (
                <p role="alert" className="mx-3 mb-2 rounded-md bg-warning-soft px-2 py-1.5 text-xs text-warning-text">
                  {t.insecureConfirm}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
