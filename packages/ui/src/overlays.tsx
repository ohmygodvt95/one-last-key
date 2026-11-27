import { AlertDialog as RAlert, Dialog as RDialog, DropdownMenu as RMenu, Tooltip as RTooltip } from 'radix-ui';
import { Check, X } from 'lucide-react';
import { type ReactElement, type ReactNode, useCallback, useRef, useState } from 'react';
import { cx } from './cx';
import { Kbd } from './display';
import { Button, IconButton, dialogContentClass } from './index';

export type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** `danger` paints the confirm button red (deleting, signing out). */
  tone?: 'default' | 'danger';
  onConfirm: () => void;
};

/** A blocking yes/no question (role alertdialog). Focus starts on Cancel; Esc cancels. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, cancelLabel, tone = 'default', onConfirm }: ConfirmDialogProps) {
  return (
    <RAlert.Root open={open} onOpenChange={onOpenChange}>
      <RAlert.Portal>
        <RAlert.Overlay className="fixed inset-0 z-50 animate-overlay-in bg-overlay" />
        <RAlert.Content className={cx(dialogContentClass, 'max-w-sm')} {...(description ? {} : { 'aria-describedby': undefined })}>
          <RAlert.Title className="text-base font-semibold">{title}</RAlert.Title>
          {description && <RAlert.Description className="mt-2 text-sm text-fg-muted">{description}</RAlert.Description>}
          <div className="mt-5 flex justify-end gap-2">
            <RAlert.Cancel asChild>
              <Button variant="secondary">{cancelLabel}</Button>
            </RAlert.Cancel>
            <RAlert.Action asChild>
              <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </RAlert.Action>
          </div>
        </RAlert.Content>
      </RAlert.Portal>
    </RAlert.Root>
  );
}

export type ConfirmOptions = Omit<ConfirmDialogProps, 'open' | 'onOpenChange' | 'onConfirm' | 'cancelLabel'> & { cancelLabel?: string };

/**
 * The promise form of ConfirmDialog, a drop-in for `window.confirm`:
 *
 *   const { confirm, dialog } = useConfirm({ cancelLabel: t.cancel });
 *   <Button onClick={async () => (await confirm({ title, confirmLabel, tone: 'danger' })) && remove()} />
 *   {dialog}
 */
export function useConfirm(defaults: { cancelLabel: string }): { confirm: (o: ConfirmOptions) => Promise<boolean>; dialog: ReactNode } {
  const [pending, setPending] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const settle = useCallback((ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setPending(null);
  }, []);
  const confirm = useCallback((o: ConfirmOptions) => {
    resolver.current?.(false);
    setPending(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);
  const dialog = pending ? (
    <ConfirmDialog {...pending} cancelLabel={pending.cancelLabel ?? defaults.cancelLabel} open onOpenChange={(o) => !o && settle(false)} onConfirm={() => settle(true)} />
  ) : null;
  return { confirm, dialog };
}

/** A side panel over the page (Radix Dialog): traps focus, closes on Esc or a click outside. */
export function Drawer({
  open,
  onOpenChange,
  title,
  closeLabel,
  side = 'left',
  showTitle = false,
  className,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Accessible name; visible only with `showTitle`. */
  title: string;
  closeLabel: string;
  side?: 'left' | 'right';
  showTitle?: boolean;
  className?: string;
  children: ReactNode;
}) {
  // Without a Radix Trigger nothing gets focus back on close, so remember who opened it.
  const opener = useRef<HTMLElement | null>(null);
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-40 animate-overlay-in bg-overlay" />
        <RDialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(e) => {
            if (!opener.current?.isConnected) return;
            e.preventDefault();
            opener.current.focus();
          }}
          className={cx(
            'fixed inset-y-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-surface-raised text-fg shadow-overlay focus:outline-none',
            side === 'left' ? 'left-0 animate-drawer-left border-r' : 'right-0 animate-drawer-right border-l',
            className,
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 p-2 pl-4">
            <RDialog.Title className={showTitle ? 'text-sm font-semibold' : 'sr-only'}>{title}</RDialog.Title>
            <RDialog.Close asChild>
              <IconButton label={closeLabel} className="ml-auto">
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

/** Hover/focus hint for a control, with an optional shortcut: <Tooltip label="Tìm" shortcut={['Ctrl', 'K']}>. It never takes clicks, so it cannot cover a neighbouring control. */
export function Tooltip({
  label,
  shortcut,
  side = 'bottom',
  delay = 400,
  children,
}: {
  label: ReactNode;
  /** One key or a chord; each entry renders as a <Kbd>. */
  shortcut?: string | readonly string[];
  side?: 'top' | 'right' | 'bottom' | 'left';
  delay?: number;
  /** A single element that accepts a ref (Button, IconButton, a DOM element). */
  children: ReactElement;
}) {
  const keys = shortcut === undefined ? [] : typeof shortcut === 'string' ? [shortcut] : shortcut;
  return (
    <RTooltip.Provider delayDuration={delay} disableHoverableContent>
      <RTooltip.Root>
        <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
        <RTooltip.Portal>
          <RTooltip.Content side={side} sideOffset={6} className="pointer-events-none z-[60] flex animate-overlay-in items-center gap-2 rounded-md bg-surface-inverse px-2 py-1 text-xs font-medium text-fg-inverse shadow-raised">
            {label}
            {keys.length > 0 && (
              <span className="flex items-center gap-0.5">
                {keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </span>
            )}
          </RTooltip.Content>
        </RTooltip.Portal>
      </RTooltip.Root>
    </RTooltip.Provider>
  );
}

export const menuContentClass = 'z-50 min-w-48 animate-menu-in rounded-card border bg-surface-raised p-1 text-fg shadow-overlay focus:outline-none';
const menuItemClass =
  'flex cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 text-sm outline-none select-none data-[disabled]:opacity-50 data-[highlighted]:bg-surface-hover';

/** A dropdown menu (role menu) anchored to `trigger`; fill it with MenuItem, MenuLabel and MenuSeparator. */
export function Menu({
  trigger,
  align = 'end',
  side = 'bottom',
  className,
  children,
  open,
  onOpenChange,
}: {
  /** A single element that accepts a ref (Button, IconButton). */
  trigger: ReactElement;
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'right' | 'bottom' | 'left';
  className?: string;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <RMenu.Root open={open} onOpenChange={onOpenChange}>
      <RMenu.Trigger asChild>{trigger}</RMenu.Trigger>
      <RMenu.Portal>
        <RMenu.Content align={align} side={side} sideOffset={6} collisionPadding={8} className={cx(menuContentClass, className)}>
          {children}
        </RMenu.Content>
      </RMenu.Portal>
    </RMenu.Root>
  );
}

export function MenuItem({
  icon,
  shortcut,
  checked,
  tone = 'default',
  disabled,
  onSelect,
  children,
}: {
  icon?: ReactNode;
  /** Shortcut hint on the right (display only). */
  shortcut?: string;
  /** Shows a check mark on the right when true (for pick-one lists such as theme or language). */
  checked?: boolean;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  onSelect?: () => void;
  children: ReactNode;
}) {
  return (
    <RMenu.Item disabled={disabled} onSelect={onSelect} className={cx(menuItemClass, tone === 'danger' && 'text-danger-text')}>
      {icon && <span className={cx('flex shrink-0', tone === 'danger' ? 'text-danger-text' : 'text-fg-subtle')}>{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {checked && <Check size={14} aria-hidden="true" className="shrink-0 text-accent-text" />}
      {shortcut && <span className="shrink-0 pl-4 text-xs text-fg-subtle">{shortcut}</span>}
    </RMenu.Item>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <RMenu.Label className="px-2 py-1 text-xs font-medium text-fg-subtle">{children}</RMenu.Label>;
}

export function MenuSeparator() {
  return <RMenu.Separator className="-mx-1 my-1 h-px bg-border" />;
}
