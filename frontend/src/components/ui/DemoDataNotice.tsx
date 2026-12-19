import {Info} from 'lucide-react';
import {cn} from '../../utils/cn';

interface DemoDataNoticeProps {
  moduleLabel?: string;
  className?: string;
}

/**
 * Clearly identifies illustrative dashboard figures so they are never mistaken
 * for live PostgreSQL database records.
 */
export function DemoDataNotice({moduleLabel, className}: DemoDataNoticeProps) {
  return (
    <div
      className={cn(
        'flex items-start gap-2.5 rounded-lg bg-[#F6ECFA] border border-[#E8DDF0] px-4 py-2.5 text-xs text-[#48235C]',
        className,
      )}
      role="note"
    >
      <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#6E3481]" aria-hidden="true" />
      <p className="leading-relaxed">
        <span className="font-semibold">Demonstration data:</span> Figures, schedules, and activity
        below are illustrative placeholders for foundation layout review
        {moduleLabel ? ` (${moduleLabel})` : ''}. They are not live database records.
      </p>
    </div>
  );
}
