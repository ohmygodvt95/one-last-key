import { ChevronDown, Search, X } from 'lucide-react';
import { type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, forwardRef } from 'react';
import { cx } from './cx';
import { Kbd } from './display';
import { Tooltip } from './tooltip';

type SearchProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'size'> & {
  value: string;
  onValueChange: (value: string) => void;
  /** Accessible name of the clear button; the button shows only when there is text and this is set. */
  clearLabel?: string;
  /** Shortcut hint shown while the field is empty, e.g. "/" (not on phone-width screens, which have no keyboard). */
  shortcut?: ReactNode;
  size?: 'sm' | 'md';
  /** Classes for the wrapper (width, flex). */
  className?: string;
};

/** A `type="search"` field (role searchbox) with a leading icon, clear button and shortcut hint. */
export const SearchInput = forwardRef<HTMLInputElement, SearchProps>(function SearchInput(
  { value, onValueChange, clearLabel, shortcut, size = 'md', className, ...rest },
  ref,
) {
  return (
    <div className={cx('relative', className)}>
      <Search size={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle" />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        className={cx(
          'w-full rounded-control border bg-surface-sunken pr-9 pl-9 text-sm text-ellipsis text-fg placeholder:text-fg-subtle focus:border-ring focus:bg-surface-raised focus:ring-2 focus:ring-ring/30 focus:outline-none [&::-webkit-search-cancel-button]:hidden',
          size === 'sm' ? 'h-8' : 'h-9',
        )}
        {...rest}
      />
      {value && clearLabel ? (
        <Tooltip label={clearLabel}>
          <button
            type="button"
            aria-label={clearLabel}
            onClick={() => onValueChange('')}
            className="focus-ring absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-fg-subtle hover:bg-surface-hover hover:text-fg"
          >
            <X size={14} />
          </button>
        </Tooltip>
      ) : !value && shortcut ? (
        <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 sm:block">
          <Kbd>{shortcut}</Kbd>
        </span>
      ) : null}
    </div>
  );
});

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & {
  /** Either pass options here or <option> children. */
  options?: readonly { value: string; label: string; disabled?: boolean }[];
  size?: 'sm' | 'md';
};

/** A styled native <select>: keyboard, screen readers and mobile pickers work as the platform intends. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ options, size = 'md', className, children, ...rest }, ref) {
  return (
    <div className={cx('relative', className)}>
      <select
        ref={ref}
        className={cx(
          'w-full appearance-none rounded-control border border-border-strong bg-surface-raised pr-8 pl-3 text-sm text-fg focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none disabled:opacity-55',
          size === 'sm' ? 'h-8' : 'h-10',
        )}
        {...rest}
      >
        {options?.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
        {children}
      </select>
      <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-fg-subtle" />
    </div>
  );
});
