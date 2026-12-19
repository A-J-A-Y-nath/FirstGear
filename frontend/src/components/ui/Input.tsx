import {forwardRef, useId, type InputHTMLAttributes, type ReactNode} from 'react';
import {cn} from '../../utils/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  leftAdornment?: ReactNode;
  rightAdornment?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({className, label, helperText, error, leftAdornment, rightAdornment, id, ...props}, ref) => {
    const autoId = useId();
    const inputId = id ?? autoId;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-medium text-[#3A1B4C]"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftAdornment && (
            <span className="pointer-events-none absolute left-3 text-[#7E668F] flex items-center">
              {leftAdornment}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error)}
            className={cn(
              'w-full h-10 rounded-lg border bg-white text-sm text-[#2A1438] placeholder:text-[#9683A4] transition-colors duration-150',
              leftAdornment ? 'pl-10' : 'pl-3.5',
              rightAdornment ? 'pr-10' : 'pr-3.5',
              error
                ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/15'
                : 'border-[#D8C7E5] hover:border-[#A569BD] focus:border-[#6E3481] focus:ring-2 focus:ring-[#6E3481]/15 focus:outline-none',
              'disabled:bg-[#F6ECFA] disabled:text-[#7E668F] disabled:cursor-not-allowed',
              className,
            )}
            {...props}
          />
          {rightAdornment && (
            <span className="absolute right-2.5 flex items-center">{rightAdornment}</span>
          )}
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

Input.displayName = 'Input';
