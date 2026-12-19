import type {ReactNode} from 'react';
import {cn} from '../../utils/cn';

export interface PageHeaderProps {
  title: string;
  description?: string;
  meta?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({title, description, meta, actions, className}: PageHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        {meta && <p className="text-xs font-medium text-[#7E668F]">{meta}</p>}
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#2A1438] sm:text-[26px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-[#5F4770]">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  );
}
