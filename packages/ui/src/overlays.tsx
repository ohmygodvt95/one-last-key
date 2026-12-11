import { AlertDialog as RAlert, Dialog as RDialog, DropdownMenu as RMenu } from 'radix-ui';
import { Check, ChevronDown, ChevronRight, X } from 'lucide-react';
import { type ReactElement, type ReactNode, useCallback, useRef, useState } from 'react';
import { cx } from './cx';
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

export const menuContentClass = 'z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-48 overflow-y-auto animate-menu-in rounded-card border bg-surface-raised p-1 text-fg shadow-overlay focus:outline-none';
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

/**
 * A row that opens a submenu beside the menu (hover, click, or the right arrow key): for a pick-one
 * list such as theme or language, so the main menu shows one row with the current `value`.
 * `inline` opens the list in place, under the row, for a menu with no room beside it (a popup).
 */
export function MenuSub({ icon, label, value, inline, children }: { icon?: ReactNode; label: string; value?: ReactNode; inline?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const row = (
    <>
      {icon && <span className="flex shrink-0 text-fg-subtle">{icon}</span>}
      <span className="shrink-0">{label}</span>
      <span className="min-w-0 flex-1 truncate text-right text-fg-subtle">{value}</span>
    </>
  );
  if (inline)
    return (
      <>
        <RMenu.Item
          aria-expanded={open}
          className={menuItemClass}
          onSelect={(e) => {
            e.preventDefault(); // keeps the menu open
            setOpen((o) => !o);
          }}
        >
          {row}
          <ChevronDown size={14} aria-hidden="true" className={cx('shrink-0 text-fg-subtle transition-transform', open && 'rotate-180')} />
        </RMenu.Item>
        {open && <RMenu.Group className="ml-4 border-l pl-1">{children}</RMenu.Group>}
      </>
    );
  return (
    <RMenu.Sub>
      <RMenu.SubTrigger className={cx(menuItemClass, 'data-[state=open]:bg-surface-hover')}>
        {row}
        <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-fg-subtle" />
      </RMenu.SubTrigger>
      <RMenu.Portal>
        <RMenu.SubContent sideOffset={4} collisionPadding={8} className={menuContentClass}>
          {children}
        </RMenu.SubContent>
      </RMenu.Portal>
    </RMenu.Sub>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <RMenu.Label className="px-2 py-1 text-xs font-medium text-fg-subtle">{children}</RMenu.Label>;
}

export function MenuSeparator() {
  return <RMenu.Separator className="-mx-1 my-1 h-px bg-border" />;
}
