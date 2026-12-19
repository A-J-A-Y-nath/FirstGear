import {ArrowRight, CheckCircle2, Clock} from 'lucide-react';
import {Button} from '../../components/ui';
import type {TrainingProgram} from './content';

interface ProgramCardProps {
  program: TrainingProgram;
  onSelect: (intent: TrainingProgram['intent']) => void;
}

export function ProgramCard({program, onSelect}: ProgramCardProps) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E8DDF0] bg-white shadow-[0_2px_10px_-4px_rgba(72,35,92,0.08)] transition-all duration-200 hover:-translate-y-1 hover:border-[#A569BD] hover:shadow-[0_18px_38px_-16px_rgba(72,35,92,0.24)]">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EFE7F5]">
        <img
          src={program.image}
          alt={program.title}
          loading="lazy"
          className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
        />
        <div
          className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#2A1438]/60 to-transparent"
          aria-hidden="true"
        />
        <span className="absolute top-3 left-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#48235C] shadow-sm backdrop-blur-sm">
          {program.badge}
        </span>
        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#2A1438]/85 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
          <Clock className="h-3 w-3" aria-hidden="true" />
          {program.duration}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between p-6 gap-5">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-lg font-bold tracking-tight text-[#2A1438] leading-snug">
              {program.title}
            </h3>
            <div className="text-right shrink-0">
              <p className="text-lg font-bold text-[#6E3481] tabular-nums">{program.priceLabel}</p>
              <p className="text-[11px] text-[#7E668F]">{program.priceMeta}</p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#5F4770]">{program.description}</p>

          <ul className="space-y-1.5 pt-1">
            {program.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2 text-xs text-[#4C365C]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#6E3481]" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <Button
          variant="primary"
          size="md"
          className="w-full"
          rightIcon={<ArrowRight className="h-4 w-4" />}
          onClick={() => onSelect(program.intent)}
        >
          {program.ctaLabel}
        </Button>
      </div>
    </article>
  );
}
