import type {ReactNode} from 'react';
import {cn} from '../../utils/cn';

export interface StatCardProps {
  label: string;
  value: string | number;
  detail?: string;
  icon?: ReactNode;
  className?: string;
}

export function StatCard({label, value, detail, icon, className}: StatCardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-[#E8DDF0] bg-white p-5 transition-colors duration-150 hover:border-[#CFB8E0]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-[#5F4770]">{label}</p>
        {icon && (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F6ECFA] text-[#6E3481]">
            {icon}
          </span>
        )}
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-[#2A1438] tabular-nums font-[var(--font-display)]">
        {value}
      </p>
      {detail && <p className="mt-1.5 text-xs text-[#7E668F]">{detail}</p>}
    </div>
  );
}
