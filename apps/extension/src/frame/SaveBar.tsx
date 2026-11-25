import { Button } from '@my-password/ui';
import { X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SaveInfo } from '../background/content';
import { errorText, t } from '../i18n';
import { rpc } from '../shared/messages';
import { useReportHeight } from './Menu';
import { useVisibleGuard } from './useVisibleGuard';

export function SaveBar({ frameId, token }: { frameId: number; token: string }) {
  const [info, setInfo] = useState<SaveInfo | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useReportHeight(ref);
  const armed = useVisibleGuard();
  const base = { frameId, token, slot: 'bar' as const };

  const load = useCallback(() => rpc<SaveInfo>({ type: 'frame:saveInfo', ...base }).then(setInfo, (e) => setError(errorText(e))), [frameId, token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void load(), [load]);

  const act = async (msg: object) => {
    setBusy(true);
    setError(null);
    try {
      await rpc({ ...msg, ...base });
    } catch (e) {
      setError(errorText(e));
      await load(); // e.g. the vault was unlocked meanwhile
      setBusy(false);
    }
  };

  if (!info) return <div ref={ref} className="p-3 text-sm">{error}</div>;
  const title = (info.decision === 'update' ? t.updateTitle : info.decision === 'locked' ? t.lockedSaveTitle : t.saveTitle).replace('{host}', info.host);
  return (
    <div ref={ref} className="space-y-3 rounded-xl bg-white p-3 text-sm dark:bg-zinc-900" role="dialog" aria-label={title}>
      <div className="flex items-start gap-2">
        <img src="icons/icon-32.png" alt="" className="mt-0.5 size-5" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{title}</p>
          {info.username && <p className="truncate text-zinc-500">{info.username}</p>}
        </div>
        <button aria-label={t.notNow} className="rounded p-0.5 text-zinc-400 hover:text-zinc-700" onClick={() => void act({ type: 'frame:dismiss', never: false })}>
          <X size={15} />
        </button>
      </div>
      {info.decision === 'locked' && <p className="text-zinc-600 dark:text-zinc-300">{t.lockedSaveBody}</p>}
      {info.decision === 'save' && info.categories.length > 0 && (
        <label className="flex items-center gap-2">
          <span className="text-zinc-600 dark:text-zinc-400">{t.category}</span>
          <select className="h-8 flex-1 rounded-md border border-zinc-300 bg-white px-2 dark:border-zinc-700 dark:bg-zinc-800" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">{t.uncategorized}</option>
            {info.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {error && <p className="text-red-600">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={busy || !armed} onClick={() => void act({ type: 'frame:save', categoryId: categoryId || null })}>
          {info.decision === 'update' ? t.update : t.save}
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act({ type: 'frame:dismiss', never: false })}>
          {t.notNow}
        </Button>
        {info.decision !== 'update' && (
          <button className="ml-auto text-xs text-zinc-500 hover:underline" disabled={busy || !armed} onClick={() => void act({ type: 'frame:dismiss', never: true })}>
            {t.never}
          </button>
        )}
      </div>
    </div>
  );
}
