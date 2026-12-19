import type {ReactNode} from 'react';
import {Inbox} from 'lucide-react';
import {cn} from '../../utils/cn';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({icon, title, description, action, className}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D8C7E5] bg-[#FAF7FC]/70 px-6 py-10 text-center',
        className,
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F6ECFA] text-[#6E3481]">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="mt-4 text-sm font-semibold text-[#2A1438]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#6E5780]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
