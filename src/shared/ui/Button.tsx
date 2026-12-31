import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-blue-700 text-white border border-blue-700 shadow-2xs hover:bg-blue-800 active:bg-blue-900',
  secondary:
    'bg-[#FDFCFA] text-stone-800 border border-[#DDD9CE] hover:bg-[#F3F1EA] hover:border-[#CBC6B8] active:bg-[#EAE7DE]',
  ghost:
    'bg-transparent text-stone-600 border border-transparent hover:bg-[#EFECE4] hover:text-stone-900',
  danger:
    'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 hover:border-red-300',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-xs font-semibold gap-1.5 rounded-md',
  md: 'h-9 px-3 text-xs font-semibold gap-1.5 rounded-md',
  lg: 'h-10 px-4 text-sm font-semibold gap-2 rounded-md',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  loading = false,
  fullWidth = false,
  disabled,
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const classes = [
    'inline-flex items-center justify-center whitespace-nowrap select-none transition-colors duration-150',
    'disabled:opacity-45 disabled:cursor-not-allowed',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    fullWidth ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <span
          className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      ) : icon ? (
        <Icon name={icon} size={size === 'lg' ? 16 : 14} />
      ) : null}
      <span>{children}</span>
    </button>
  );
}
