import { X } from 'lucide-react';
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { cx } from './cx';
import { Tooltip } from './tooltip';

export type ToastOptions = {
  /** Reusing an id replaces that toast and restarts its timer (e.g. repeated "copied"). */
  id?: string;
  message: ReactNode;
  tone?: 'neutral' | 'success' | 'danger';
  /** One inline action such as Undo; clicking it also dismisses the toast. */
  action?: { label: string; onClick: () => void };
  /** Milliseconds before it goes away; 0 keeps it until dismissed. Default 4000 (6000 with an action). */
  duration?: number;
};

type ToastEntry = Required<Pick<ToastOptions, 'id' | 'message' | 'tone' | 'duration'>> & Pick<ToastOptions, 'action'> & { seq: number };

export type ToastApi = {
  /** Shows a toast and returns its id. A bare string is shorthand for `{ message }`. */
  show: (toast: ToastOptions | string) => string;
  /** Dismisses one toast, or all of them without an id. */
  dismiss: (id?: string) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast needs a <ToastProvider> above it');
  return api;
}

const toneClass = { neutral: '', success: 'text-success', danger: 'text-danger' } as const;

function ToastItem({ toast, closeLabel, onDismiss }: { toast: ToastEntry; closeLabel?: string; onDismiss: (id: string) => void }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!toast.duration || paused) return;
    const timer = setTimeout(() => onDismiss(toast.id), toast.duration);
    return () => clearTimeout(timer);
  }, [toast.id, toast.seq, toast.duration, paused, onDismiss]);
  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto flex max-w-full animate-toast-in items-center gap-3 rounded-control bg-surface-inverse py-2 pr-2 pl-3 text-ui font-medium text-fg-inverse shadow-overlay"
    >
      {toast.tone !== 'neutral' && <span aria-hidden="true" className={cx('size-2 shrink-0 rounded-full bg-current', toneClass[toast.tone])} />}
      <span className="min-w-0 flex-1 py-0.5 pr-1">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action!.onClick();
            onDismiss(toast.id);
          }}
          className="focus-ring shrink-0 rounded-md px-2 py-0.5 font-semibold text-accent underline-offset-2 hover:underline"
        >
          {toast.action.label}
        </button>
      )}
      {closeLabel && (
        <Tooltip label={closeLabel} side="top">
          <button type="button" aria-label={closeLabel} onClick={() => onDismiss(toast.id)} className="focus-ring flex size-6 shrink-0 items-center justify-center rounded-md opacity-70 hover:opacity-100">
            <X size={14} />
          </button>
        </Tooltip>
      )}
    </div>
  );
}

/**
 * Hosts the toasts for everything below it. Each toast is a polite live region (role status).
 * `closeLabel` adds a dismiss button to every toast; `className` positions the stack
 * (default: bottom centre of the viewport).
 */
export function ToastProvider({ children, closeLabel, className, max = 3 }: { children: ReactNode; closeLabel?: string; className?: string; max?: number }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id?: string) => setToasts((list) => (id === undefined ? [] : list.filter((t) => t.id !== id))), []);
  const show = useCallback(
    (input: ToastOptions | string) => {
      const o = typeof input === 'string' ? { message: input } : input;
      const n = ++seq.current;
      const entry: ToastEntry = { id: o.id ?? `toast-${n}`, message: o.message, tone: o.tone ?? 'neutral', action: o.action, duration: o.duration ?? (o.action ? 6000 : 4000), seq: n };
      setToasts((list) => [...list.filter((t) => t.id !== entry.id), entry].slice(-max));
      return entry.id;
    },
    [max],
  );
  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={cx('pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4', className)}>
        {toasts.map((t) => (
          <ToastItem key={`${t.id}-${t.seq}`} toast={t} closeLabel={closeLabel} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
