import {cn} from '../../utils/cn';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  collapsed?: boolean;
  className?: string;
}

/**
 * Crisp geometric FirstGear steering/gear brand mark + wordmark.
 */
export function BrandLogo({variant = 'light', collapsed = false, className}: BrandLogoProps) {
  const isLight = variant === 'light';
  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
          isLight ? 'bg-[#6E3481] text-white' : 'bg-[#48235C] text-white',
        )}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="2.2" />
          <path d="M12 4v5.8M5.2 15.5l4.9-2.4M18.8 15.5l-4.9-2.4" strokeLinecap="round" />
        </svg>
      </span>
      {!collapsed && (
        <span
          className={cn(
            'text-lg font-bold tracking-tight whitespace-nowrap font-[var(--font-display)]',
            isLight ? 'text-white' : 'text-[#48235C]',
          )}
        >
          FirstGear
        </span>
      )}
    </div>
  );
}
