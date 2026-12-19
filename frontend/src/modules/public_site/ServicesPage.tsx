import {ArrowRight} from 'lucide-react';
import {Link} from 'react-router-dom';
import {Button} from '../../components/ui';
import {SERVICES} from './content';
import {ServiceCard} from './ServiceCard';
import {useIntentNavigation} from './useIntentNavigation';

const STEPS = [
  {
    step: '01',
    title: 'Choose a program or service',
    text: 'Pick a driving course, trial lesson, or licence assistance option from our catalog.',
  },
  {
    step: '02',
    title: 'Sign in or create your account',
    text: 'Learners and parents share one account. Your chosen service is saved across login.',
  },
  {
    step: '03',
    title: 'Complete enrollment & start driving',
    text: 'Upload your documents once, confirm your preferred slot, and track every lesson.',
  },
];

export function ServicesPage() {
  const handleSelectIntent = useIntentNavigation();

  return (
    <div className="bg-[#FAF7FC] py-14 lg:py-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-8 space-y-14">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6E3481]">
            Services
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-[#2A1438]">
            Support from your first enquiry to test day
          </h1>
          <p className="text-base text-[#5F4770]">
            Every service card connects straight into the FirstGear platform — whether you are
            booking a trial, enrolling in a package, or tracking your driving progress.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((service) => (
            <ServiceCard
              key={service.id}
              service={service}
              onSelect={handleSelectIntent}
            />
          ))}
        </div>

        <div className="rounded-3xl border border-[#E8DDF0] bg-white p-8 lg:p-10 space-y-8">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-[#2A1438]">How it works</h2>
            <p className="text-sm text-[#5F4770]">Three straightforward steps to get on the road.</p>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {STEPS.map((item) => (
              <div key={item.step} className="space-y-2">
                <span className="font-mono text-sm font-bold text-[#6E3481]">{item.step}</span>
                <h3 className="text-base font-bold text-[#2A1438]">{item.title}</h3>
                <p className="text-sm leading-relaxed text-[#5F4770]">{item.text}</p>
              </div>
            ))}
          </div>
          <div>
            <Link to="/signup">
              <Button rightIcon={<ArrowRight className="h-4 w-4" />}>Get Started</Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
