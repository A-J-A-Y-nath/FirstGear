import {ArrowUpRight} from 'lucide-react';
import type {ServiceItem} from './content';

interface ServiceCardProps {
  service: ServiceItem;
  onSelect: (intent: ServiceItem['intent']) => void;
}

export function ServiceCard({service, onSelect}: ServiceCardProps) {
  const Icon = service.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(service.intent)}
      className="group text-left rounded-2xl border border-[#E8DDF0] bg-white p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#A569BD] hover:shadow-[0_14px_34px_-16px_rgba(72,35,92,0.22)] focus-visible:outline-2 focus-visible:outline-[#6E3481] cursor-pointer flex flex-col justify-between gap-4"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F6ECFA] text-[#6E3481] transition-colors duration-200 group-hover:bg-[#6E3481] group-hover:text-white">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <ArrowUpRight
            className="h-4 w-4 text-[#A569BD] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#48235C]"
            aria-hidden="true"
          />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-[#2A1438] group-hover:text-[#48235C]">
            {service.title}
          </h3>
          <p className="text-sm leading-relaxed text-[#5F4770]">{service.description}</p>
        </div>
      </div>
      <span className="text-xs font-semibold text-[#6E3481] group-hover:text-[#48235C]">
        {service.ctaLabel}
      </span>
    </button>
  );
}
