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
    'bg-[#6965DB] text-white border border-[#6965DB] hover:bg-[#5753C9] active:bg-[#4945B5]',
  secondary:
    'bg-[#F3F3F7] text-[#1B1B1F] border border-transparent hover:bg-[#E7E7F1] active:bg-[#DCDCEB]',
  ghost:
    'bg-transparent text-[#5B5B66] border border-transparent hover:bg-[#F3F3F7] hover:text-[#1B1B1F]',
  danger:
    'bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FECACA] active:bg-[#FCA5A5]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-xs font-medium gap-1.5 rounded-lg',
  md: 'h-9 px-3.5 text-xs font-semibold gap-1.5 rounded-lg',
  lg: 'h-10 px-4 text-sm font-semibold gap-2 rounded-lg',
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
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6965DB]',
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
