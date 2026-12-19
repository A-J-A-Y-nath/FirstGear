import {Loader2} from 'lucide-react';
import {cn} from '../../utils/cn';

export function LoadingState({
  label = 'Loading...',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn('flex flex-col items-center justify-center gap-3 py-10 text-[#6E3481]', className)}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
      <p className="text-sm font-medium text-[#5F4770]">{label}</p>
    </div>
  );
}

export function SkeletonRow({columns}: {columns: number}) {
  return (
    <tr>
      {Array.from({length: columns}).map((_, idx) => (
        <td key={idx} className="px-4 py-3.5">
          <div className="h-4 w-full max-w-[160px] rounded bg-[#EFE7F5] animate-pulse" />
        </td>
      ))}
    </tr>
  );
}
