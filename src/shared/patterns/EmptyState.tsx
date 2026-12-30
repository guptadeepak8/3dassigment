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
    <div className={['pattern-empty', className].filter(Boolean).join(' ')}>
      <div className="pattern-empty__icon">
        <Icon name={icon} size={22} />
      </div>
      <h3 className="pattern-empty__title">{title}</h3>
      <p className="pattern-empty__description">{description}</p>
      {actions ? <div className="pattern-empty__actions">{actions}</div> : null}
    </div>
  );
}
