import { Checkbox as RCheckbox, Dialog as RDialog } from 'radix-ui';
import { Check, Eye, EyeOff, X } from 'lucide-react';
import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, forwardRef, useId, useState } from 'react';

import { cx } from './cx';
import { Tooltip, type TooltipProps } from './tooltip';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const variants: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  secondary:
    'border border-border-strong bg-surface-raised text-fg hover:bg-surface-hover',
  ghost: 'text-fg-muted hover:bg-surface-hover hover:text-fg',
  danger: 'bg-danger text-on-danger hover:bg-danger-hover',
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }>(
  function Button({ variant = 'primary', size = 'md', className, ...rest }, ref) {
    return (
      <button
        ref={ref}
        className={cx(
          'focus-ring inline-flex items-center justify-center gap-2 rounded-control font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55',
          size === 'sm' ? 'h-8 px-2.5 text-sm' : 'h-10 px-4 text-sm',
          variants[variant],
          className,
        )}
        {...rest}
      />
    );
  },
);

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** The accessible name, and the tooltip text unless `tooltip` says otherwise. */
  label: string;
  /** Tooltip text when it should differ from the name; `false` for no tooltip. */
  tooltip?: ReactNode | false;
  /** Key caps shown in the tooltip. */
  shortcut?: string | readonly string[];
  tooltipSide?: TooltipProps['side'];
  tooltipAlign?: TooltipProps['align'];
};

/** An icon-only button. Its name is `aria-label`; the same text shows as a tooltip on hover and keyboard focus. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, tooltip, shortcut, tooltipSide, tooltipAlign, className, ...rest },
  ref,
) {
  const button = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={cx(
        'focus-ring inline-flex size-8 shrink-0 items-center justify-center rounded-control text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg disabled:cursor-not-allowed disabled:opacity-55',
        className,
      )}
      {...rest}
    />
  );
  if (tooltip === false) return button;
  return (
    <Tooltip label={tooltip ?? label} shortcut={shortcut} side={tooltipSide} align={tooltipAlign}>
      {button}
    </Tooltip>
  );
});

/** Field styling without a width, for inputs sized by the caller. */
export const inputBaseClass =
  'rounded-control border border-border-strong bg-surface-raised px-3 text-sm text-fg placeholder:text-fg-subtle focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30 disabled:opacity-55';

export const inputClass = `h-10 w-full ${inputBaseClass}`;

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(inputClass, className)} {...rest} />;
});

export const PasswordInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { showLabel: string; hideLabel: string }>(
  function PasswordInput({ showLabel, hideLabel, className, ...rest }, ref) {
    const [visible, setVisible] = useState(false);
    return (
      <div className="relative">
        <input ref={ref} type={visible ? 'text' : 'password'} className={cx(inputClass, 'pr-10 font-mono', className)} {...rest} />
        <IconButton
          label={visible ? hideLabel : showLabel}
          onClick={() => setVisible((v) => !v)}
          className="absolute top-1 right-1"
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </IconButton>
      </div>
    );
  },
);

export function Field({ label, error, hint, children }: { label: string; error?: string | null; hint?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-fg">
        {label}
      </label>
      {children(id)}
      {error ? (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      ) : hint ? (
        <div className="text-xs text-fg-subtle">{hint}</div>
      ) : null}
    </div>
  );
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <RCheckbox.Root
        id={id}
        checked={checked}
        onCheckedChange={(v) => onChange(v === true)}
        className="focus-ring mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded border border-border-strong bg-surface-raised data-[state=checked]:border-accent data-[state=checked]:bg-accent"
      >
        <RCheckbox.Indicator>
          <Check size={13} className="text-on-accent" strokeWidth={3} />
        </RCheckbox.Indicator>
      </RCheckbox.Root>
      <label htmlFor={id} className="text-sm text-fg-muted">
        {children}
      </label>
    </div>
  );
}

/** Centred panel shared by Dialog and ConfirmDialog. */
export const dialogContentClass =
  'fixed top-1/2 left-1/2 z-50 max-h-[85vh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 animate-dialog-in overflow-y-auto rounded-dialog border bg-surface-raised p-5 text-fg shadow-overlay focus:outline-none';

export function Dialog({
  open,
  onOpenChange,
  title,
  children,
  closeLabel,
  size = 'md',
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  closeLabel: string;
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-40 animate-overlay-in bg-overlay" />
        <RDialog.Content
          aria-describedby={undefined}
          className={cx(dialogContentClass, size === 'lg' ? 'max-w-2xl' : size === 'sm' ? 'max-w-sm' : 'max-w-md')}
        >
          <div className="mb-4 flex items-center justify-between gap-4">
            <RDialog.Title className="text-base font-semibold">{title}</RDialog.Title>
            <RDialog.Close asChild>
              <IconButton label={closeLabel}>
                <X size={16} />
              </IconButton>
            </RDialog.Close>
          </div>
          {children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export function Alert({ tone = 'error', children }: { tone?: 'error' | 'info' | 'warning' | 'success'; children: ReactNode }) {
  const tones = {
    error: 'border-danger-border bg-danger-soft text-danger-text',
    warning: 'border-warning-border bg-warning-soft text-warning-text',
    success: 'border-success-border bg-success-soft text-success-text',
    info: 'border-accent-border bg-accent-soft text-accent-text',
  };
  return <div role={tone === 'error' ? 'alert' : 'status'} className={cx('rounded-control border px-3 py-2 text-sm', tones[tone])}>{children}</div>;
}

export { cx };
export * from './display';
export * from './inputs';
export * from './overlays';
export * from './tooltip';
export * from './tour';
export * from './toast';
export * from './detail';
export * from './command';
