import {Link} from 'react-router-dom';
import {ArrowRight, Award, CheckCircle2, ShieldCheck, Users} from 'lucide-react';
import {Button} from '../../components/ui';
import {HERO_IMAGE, SCHOOL_STATS, WHY_CHOOSE_US} from './content';

export function AboutPage() {
  return (
    <div>
      <section className="relative overflow-hidden bg-[#48235C] py-20 text-white">
        <img
          src={HERO_IMAGE}
          alt="FirstGear training vehicle"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-25"
        />
        <div className="relative mx-auto max-w-7xl px-6 lg:px-8 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E8DDF0]">
            About FirstGear
          </p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl max-w-2xl">
            Driving education modernized for real city roads
          </h1>
          <p className="text-base text-[#EDE2F5] max-w-2xl leading-relaxed">
            Based in Pune, FirstGear trains around 120 new learners every month — from college
            students riding their first scooter to office professionals mastering dense city
            traffic in dual-control cars.
          </p>
        </div>
      </section>

      <section className="bg-white py-14 border-b border-[#EFE7F5]">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-6 sm:grid-cols-4 lg:px-8">
          {SCHOOL_STATS.map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-[#E8DDF0] bg-[#FAF7FC] p-5 text-center">
              <p className="text-3xl font-bold text-[#48235C] tabular-nums font-[var(--font-display)]">
                {stat.value}
              </p>
              <p className="mt-1 text-xs font-medium text-[#6E5780]">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#FAF7FC] py-20">
        <div className="mx-auto max-w-7xl px-6 lg:px-8 space-y-12">
          <div className="grid gap-8 md:grid-cols-3">
            {[
              {
                icon: ShieldCheck,
                title: 'Safety-First Fleet',
                text: 'Every training car features dual brakes for immediate instructor support, routine service schedules, and up-to-date insurance papers.',
              },
              {
                icon: Users,
                title: 'One Unified Account',
                text: 'Learners and parents share one account to view enrolled courses, upload KYC documents, check lesson progress, and prepare for tests.',
              },
              {
                icon: Award,
                title: 'Complete RTO Guidance',
                text: 'No missed 30-day waiting periods or 6-month learner licence expiries — we guide you smoothly from paperwork to test day.',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="rounded-2xl border border-[#E8DDF0] bg-white p-7 space-y-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F6ECFA] text-[#6E3481]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h2 className="text-lg font-bold text-[#2A1438]">{card.title}</h2>
                  <p className="text-sm leading-relaxed text-[#5F4770]">{card.text}</p>
                </div>
              );
            })}
          </div>

          <div className="rounded-3xl border border-[#E8DDF0] bg-white p-8 lg:p-10 space-y-6">
            <h2 className="text-2xl font-bold text-[#2A1438]">Our training principles</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {WHY_CHOOSE_US.map((item) => (
                <div key={item.title} className="flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-[#6E3481]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#2A1438]">{item.title}</p>
                    <p className="text-sm text-[#5F4770]">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/training">
                <Button rightIcon={<ArrowRight className="h-4 w-4" />}>Explore Training</Button>
              </Link>
              <Link to="/signup">
                <Button variant="outline">Create Account</Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
