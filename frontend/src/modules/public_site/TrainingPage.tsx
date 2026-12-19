import {useState} from 'react';
import {TRAINING_PROGRAMS} from './content';
import {ProgramCard} from './ProgramCard';
import {useIntentNavigation} from './useIntentNavigation';
import {cn} from '../../utils/cn';

const FILTER_TABS = [
  {label: 'All Programs', value: 'all'},
  {label: 'Car', value: 'car'},
  {label: 'Two-Wheeler', value: 'two_wheeler'},
  {label: 'Licence & Test', value: 'licence'},
] as const;

type FilterTab = (typeof FILTER_TABS)[number]['value'];

export function TrainingPage() {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const handleSelectIntent = useIntentNavigation();

  const filtered =
    activeTab === 'all'
      ? TRAINING_PROGRAMS
      : TRAINING_PROGRAMS.filter((p) => p.category === activeTab);

  return (
    <div className="bg-[#FAF7FC] py-14 lg:py-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-8 space-y-10">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6E3481]">
            Training Programs
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-[#2A1438]">
            Structured courses built around your pace
          </h1>
          <p className="text-base text-[#5F4770]">
            Select any program below to get started. New visitors will sign in or create an
            account first, and we will preserve your chosen program automatically.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setActiveTab(tab.value)}
              className={cn(
                'rounded-full px-4 py-2 text-sm font-medium transition-colors cursor-pointer',
                activeTab === tab.value
                  ? 'bg-[#6E3481] text-white'
                  : 'border border-[#E8DDF0] bg-white text-[#5F4770] hover:border-[#A569BD] hover:text-[#48235C]',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((program) => (
            <ProgramCard
              key={program.id}
              program={program}
              onSelect={handleSelectIntent}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
