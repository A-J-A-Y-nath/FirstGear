import {Link} from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
} from 'lucide-react';
import {Button} from '../../components/ui';
import {
  CONTACT_INFO,
  HERO_IMAGE,
  SCHOOL_STATS,
  SERVICES,
  TESTIMONIALS,
  TRAINING_PROGRAMS,
  WHY_CHOOSE_US,
} from './content';
import {ProgramCard} from './ProgramCard';
import {ServiceCard} from './ServiceCard';
import {useIntentNavigation} from './useIntentNavigation';

export function LandingPage() {
  const handleSelectIntent = useIntentNavigation();

  return (
    <div>
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden bg-[#2A1438] text-white">
        <img
          src={HERO_IMAGE}
          alt="FirstGear dual-control training car driving on a calm city boulevard at twilight"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#2A1438]/95 via-[#48235C]/78 to-[#2A1438]/40"
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-7xl px-6 py-24 sm:py-28 lg:px-8 lg:py-32">
          <div className="max-w-2xl space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-medium tracking-wide text-[#F6ECFA] backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-[#E8DDF0]" aria-hidden="true" />
              Pune&apos;s Modern Dual-Control Driving School
            </span>

            <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Learn to drive with calm confidence — from first call to licence day.
            </h1>

            <p className="text-base leading-relaxed text-[#EDE2F5] sm:text-lg max-w-xl">
              FirstGear pairs patient certified instructors, dual-control cars, scooters,
              structured lesson tracking, and end-to-end RTO support inside one seamless platform.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link to="/training">
                <Button
                  size="lg"
                  className="bg-white text-[#48235C] hover:bg-[#F6ECFA] active:bg-[#E8DDF0]"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Explore Training
                </Button>
              </Link>
              <Link to="/signup">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/35 bg-white/10 text-white hover:bg-white/20 hover:border-white/50 backdrop-blur-sm"
                >
                  Get Started
                </Button>
              </Link>
            </div>
          </div>

          {/* Floating stats strip */}
          <div className="mt-16 grid grid-cols-2 gap-4 rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-md sm:grid-cols-4">
            {SCHOOL_STATS.map((stat) => (
              <div key={stat.label} className="space-y-1">
                <p className="text-2xl font-bold text-white tabular-nums sm:text-3xl font-[var(--font-display)]">
                  {stat.value}
                </p>
                <p className="text-xs font-medium text-[#E8DDF0]">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. About FirstGear Section */}
      <section id="about" className="bg-white py-20 lg:py-24 border-b border-[#EFE7F5]">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6E3481]">
              About FirstGear
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-[#2A1438] sm:text-4xl">
              Built for nervous beginners, busy commuters, and families across Pune.
            </h2>
            <p className="text-base leading-relaxed text-[#5F4770]">
              We replaced whiteboard timetables and scattered phone calls with a disciplined,
              transparent training experience. Every learner gets a dedicated plan, documented
              skill progress, predictable slots between 6 AM and 8 PM, and timely reminders before
              every RTO milestone.
            </p>
            <ul className="space-y-2.5 pt-1 text-sm text-[#3A1B4C]">
              {[
                '12 dual-control training cars equipped with auxiliary instructor brakes',
                '6 modern scooters for safe, balanced two-wheeler coaching',
                'Morning & evening shifts with home pick-up and woman-instructor preference',
                'Unified learner & parent dashboard to track progress transparently',
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#6E3481]" aria-hidden="true" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <Link to="/about">
                <Button variant="secondary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Learn more about us
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-3xl border border-[#E8DDF0] shadow-[0_22px_50px_-20px_rgba(72,35,92,0.22)]">
              <img
                src={TRAINING_PROGRAMS[0].image}
                alt="FirstGear instructor coaching a learner inside a dual-control car"
                className="aspect-[4/3] w-full object-cover object-center"
              />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-4 rounded-2xl border border-white/25 bg-[#2A1438]/88 px-5 py-3.5 text-white backdrop-blur-md">
                <div className="flex items-center gap-3">
                  <Award className="h-6 w-6 shrink-0 text-[#E8DDF0]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold">Structured 4-Course Curriculum</p>
                    <p className="text-xs text-[#D8C7E5]">
                      Road signs, simulator prep, city traffic &amp; test readiness
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Training Programs Section */}
      <section id="training" className="bg-[#FAF7FC] py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8 space-y-12">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6E3481]">
                Training Programs
              </p>
              <h2 className="text-3xl font-bold tracking-tight text-[#2A1438] sm:text-4xl">
                Choose the right course for your journey
              </h2>
              <p className="text-base text-[#5F4770]">
                From first-time scooter riders to full car + licence packages and confidence
                refresher lessons.
              </p>
            </div>
            <Link to="/training" className="shrink-0">
              <Button variant="outline" rightIcon={<ArrowRight className="h-4 w-4" />}>
                View all programs
              </Button>
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {TRAINING_PROGRAMS.map((program) => (
              <ProgramCard
                key={program.id}
                program={program}
                onSelect={handleSelectIntent}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 4. Driving School Services Section */}
      <section id="services" className="bg-white py-20 lg:py-24 border-y border-[#EFE7F5]">
        <div className="mx-auto max-w-7xl px-6 lg:px-8 space-y-12">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6E3481]">
                Our Services
              </p>
              <h2 className="text-3xl font-bold tracking-tight text-[#2A1438] sm:text-4xl">
                Everything from trial lessons to RTO paperwork
              </h2>
              <p className="text-base text-[#5F4770]">
                Click any service below to continue straight into your dashboard — or sign in
                first and we will take you right where you left off.
              </p>
            </div>
            <Link to="/services" className="shrink-0">
              <Button variant="outline" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Explore all services
              </Button>
            </Link>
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
        </div>
      </section>

      {/* 5. Why Choose Us Section */}
      <section className="firstgear-doodle-bg py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8 space-y-12">
          <div className="mx-auto max-w-2xl text-center space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6E3481]">
              Why Choose FirstGear
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-[#2A1438] sm:text-4xl">
              Safer learning, clearer schedules, zero guesswork
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WHY_CHOOSE_US.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#DFCEE9] bg-white/95 p-6 shadow-[0_6px_22px_-12px_rgba(72,35,92,0.16)] space-y-3"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#48235C] text-white">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-bold text-[#2A1438]">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-[#5F4770]">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Student Testimonials Section */}
      <section className="bg-white py-20 lg:py-24 border-b border-[#EFE7F5]">
        <div className="mx-auto max-w-7xl px-6 lg:px-8 space-y-12">
          <div className="mx-auto max-w-2xl text-center space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6E3481]">
              Student Stories
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-[#2A1438] sm:text-4xl">
              Trusted by learners and parents across Pune
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <figure
                key={t.name}
                className="flex flex-col justify-between rounded-2xl border border-[#E8DDF0] bg-[#FAF7FC] p-6 space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-1 text-[#6E3481]" aria-label="5 out of 5 stars">
                    {Array.from({length: 5}).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-current" aria-hidden="true" />
                    ))}
                  </div>
                  <blockquote className="text-sm leading-relaxed text-[#3A1B4C]">
                    &ldquo;{t.quote}&rdquo;
                  </blockquote>
                </div>
                <figcaption className="border-t border-[#E8DDF0] pt-4">
                  <p className="text-sm font-semibold text-[#2A1438]">{t.name}</p>
                  <p className="text-xs text-[#6E5780]">{t.role}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Contact Info & CTA Section */}
      <section id="contact" className="bg-[#48235C] py-16 lg:py-20 text-white">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Ready to get behind the wheel?
              </h2>
              <p className="text-base text-[#E8DDF0] max-w-xl">
                Create your unified Learner &amp; Parent account today, explore available courses,
                or reach our Pune office directly for a trial lesson.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link to="/signup">
                  <Button
                    size="lg"
                    className="bg-white text-[#48235C] hover:bg-[#F6ECFA]"
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    Get Started Free
                  </Button>
                </Link>
                <Link to="/contact">
                  <Button
                    size="lg"
                    variant="outline"
                    className="border-white/35 bg-white/10 text-white hover:bg-white/20"
                  >
                    Contact Office
                  </Button>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-sm space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 shrink-0 mt-0.5 text-[#E8DDF0]" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-white">Training Office</p>
                  <p className="text-[#E8DDF0]">{CONTACT_INFO.address}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="h-5 w-5 shrink-0 mt-0.5 text-[#E8DDF0]" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-white">Phone</p>
                  <p className="text-[#E8DDF0]">{CONTACT_INFO.phone}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="h-5 w-5 shrink-0 mt-0.5 text-[#E8DDF0]" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-white">Email</p>
                  <p className="text-[#E8DDF0]">{CONTACT_INFO.email}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="h-5 w-5 shrink-0 mt-0.5 text-[#E8DDF0]" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-white">Operating Hours</p>
                  <p className="text-[#E8DDF0]">{CONTACT_INFO.hours}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
