import type {HTMLAttributes, ReactNode} from 'react';
import {cn} from '../../utils/cn';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const paddingMap = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function Card({className, padding = 'md', children, ...props}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-[#E8DDF0] bg-white shadow-[0_1px_2px_0_rgba(72,35,92,0.03)]',
        paddingMap[padding],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface SummaryCardProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SummaryCard({title, subtitle, action, children, className}: SummaryCardProps) {
  return (
    <Card padding="none" className={cn('overflow-hidden', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFE7F5] px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[#2A1438] truncate">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-[#6E5780]">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="p-5">{children}</div>
    </Card>
  );
}
