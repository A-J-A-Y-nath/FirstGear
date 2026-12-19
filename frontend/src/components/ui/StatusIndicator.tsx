import {AlertCircle, CheckCircle2, Clock3, Info, XCircle} from 'lucide-react';
import {cn} from '../../utils/cn';

export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

interface StatusIndicatorProps {
  label: string;
  tone?: StatusTone;
  className?: string;
}

const toneStyles: Record<StatusTone, {text: string; icon: typeof Info}> = {
  success: {text: 'text-[#166534]', icon: CheckCircle2},
  warning: {text: 'text-[#9A3412]', icon: Clock3},
  error: {text: 'text-[#991B1B]', icon: XCircle},
  info: {text: 'text-[#6E3481]', icon: Info},
  neutral: {text: 'text-[#5F4770]', icon: AlertCircle},
};

/**
 * Clean unboxed status indicator pairing icon + text label for accessibility
 * (never conveys critical state by color alone or uses decorative pulsing dots).
 */
export function StatusIndicator({label, tone = 'neutral', className}: StatusIndicatorProps) {
  const {text, icon: Icon} = toneStyles[tone];
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap', text, className)}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
