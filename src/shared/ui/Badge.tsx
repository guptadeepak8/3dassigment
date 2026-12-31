import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export type BadgeVariant =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

export interface BadgeProps {
  variant?: BadgeVariant;
  icon?: IconName;
  className?: string;
  children: ReactNode;
}

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  neutral: 'bg-[#F3F3F7] text-[#4A4A55] border-transparent',
  primary: 'bg-[#ECEBFF] text-[#4F46E5] border-[#DDD9FF]',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  info: 'bg-[#ECEBFF] text-[#4F46E5] border-[#DDD9FF]',
};

export function Badge({
  variant = 'neutral',
  icon,
  className = '',
  children,
}: BadgeProps) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-tight',
        BADGE_VARIANTS[variant],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {icon ? <Icon name={icon} size={12} /> : null}
      <span>{children}</span>
    </span>
  );
}
