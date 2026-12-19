import {forwardRef, type ButtonHTMLAttributes, type ReactNode} from 'react';
import {Loader2} from 'lucide-react';
import {cn} from '../../utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[#6E3481] text-white hover:bg-[#5A2C70] active:bg-[#48235C] border border-transparent shadow-[0_1px_2px_0_rgba(72,35,92,0.18)]',
  secondary:
    'bg-[#F6ECFA] text-[#48235C] hover:bg-[#E8DDF0] active:bg-[#DECDE9] border border-[#E8DDF0]',
  outline:
    'bg-white text-[#48235C] hover:bg-[#F6ECFA] border border-[#D8C7E5] hover:border-[#A569BD]',
  ghost:
    'bg-transparent text-[#5A2C70] hover:bg-[#F6ECFA] hover:text-[#48235C] border border-transparent',
  danger:
    'bg-[#B91C1C] text-white hover:bg-[#991B1B] border border-transparent',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        className={cn(
          'inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed',
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>
        )}
        <span>{children}</span>
        {!isLoading && rightIcon && <span className="shrink-0 flex items-center">{rightIcon}</span>}
      </button>
    );
  },
);

Button.displayName = 'Button';
