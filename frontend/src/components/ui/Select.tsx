import {forwardRef, useId, type SelectHTMLAttributes} from 'react';
import {ChevronDown} from 'lucide-react';
import {cn} from '../../utils/cn';

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options: SelectOption[];
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({className, label, error, helperText, options, id, ...props}, ref) => {
    const autoId = useId();
    const selectId = id ?? autoId;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label htmlFor={selectId} className="block text-sm font-medium text-[#3A1B4C]">
            {label}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            aria-invalid={Boolean(error)}
            className={cn(
              'w-full h-10 appearance-none rounded-lg border bg-white pl-3.5 pr-9 text-sm text-[#2A1438] transition-colors duration-150',
              error
                ? 'border-[#DC2626] focus:border-[#DC2626]'
                : 'border-[#D8C7E5] hover:border-[#A569BD] focus:border-[#6E3481] focus:ring-2 focus:ring-[#6E3481]/15 focus:outline-none',
              'disabled:bg-[#F6ECFA] disabled:text-[#7E668F] disabled:cursor-not-allowed',
              className,
            )}
            {...props}
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7E668F]"
            aria-hidden="true"
          />
        </div>
        {error ? (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {error}
          </p>
        ) : (
          helperText && <p className="text-xs text-[#6E5780]">{helperText}</p>
        )}
      </div>
    );
  },
);

Select.displayName = 'Select';
