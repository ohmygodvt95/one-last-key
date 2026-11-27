import { Button, LogoTile } from '@my-password/ui';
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
    <div ref={ref} className="space-y-3 rounded-xl bg-surface-raised p-3 text-sm" role="dialog" aria-label={title}>
      <div className="flex items-start gap-2">
        <LogoTile size={20} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{title}</p>
          {info.username && <p className="truncate text-fg-subtle">{info.username}</p>}
        </div>
        <button aria-label={t.notNow} className="rounded p-0.5 text-fg-subtle hover:text-fg" onClick={() => void act({ type: 'frame:dismiss', never: false })}>
          <X size={15} />
        </button>
      </div>
      {info.decision === 'locked' && <p className="text-fg-muted">{t.lockedSaveBody}</p>}
      {info.decision === 'save' && info.categories.length > 0 && (
        <label className="flex items-center gap-2">
          <span className="text-fg-muted">{t.category}</span>
          <select className="h-8 flex-1 rounded-md border border-border-strong bg-surface-raised px-2" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">{t.uncategorized}</option>
            {info.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {error && <p className="text-danger-text">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={busy || !armed} onClick={() => void act({ type: 'frame:save', categoryId: categoryId || null })}>
          {info.decision === 'update' ? t.update : t.save}
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act({ type: 'frame:dismiss', never: false })}>
          {t.notNow}
        </Button>
        {info.decision !== 'update' && (
          <button className="ml-auto text-xs text-fg-subtle hover:underline" disabled={busy || !armed} onClick={() => void act({ type: 'frame:dismiss', never: true })}>
            {t.never}
          </button>
        )}
      </div>
    </div>
  );
}
