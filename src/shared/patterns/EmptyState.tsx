import type { ReactNode } from 'react';
import { Icon, type IconName } from '../ui/Icon';

export interface EmptyStateProps {
  icon?: IconName;
  title: string;
  description: string;
  actions?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon = 'layers',
  title,
  description,
  actions,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={[
        'flex flex-col items-center justify-center rounded-lg border border-[#E5E2DA] bg-[#FDFCFA] p-4 text-center shadow-sm',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-md bg-blue-50 text-blue-700">
        <Icon name={icon} size={18} />
      </div>
      <h3 className="text-sm font-semibold text-stone-900">{title}</h3>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-stone-500">
        {description}
      </p>
      {actions ? (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
