import {useEffect, type ReactNode} from 'react';
import {X} from 'lucide-react';
import {cn} from '../../utils/cn';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

const widthMap = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: ModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2A1438]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'w-full rounded-xl border border-[#E8DDF0] bg-white shadow-[0_20px_50px_-15px_rgba(42,20,56,0.28)] overflow-hidden',
          widthMap[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#EFE7F5] px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#2A1438]">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-[#6E5780]">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-[#7E668F] hover:bg-[#F6ECFA] hover:text-[#48235C] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-6 py-5 max-h-[70vh] overflow-y-auto">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-[#EFE7F5] bg-[#FAF7FC] px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
