import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, MapPin, Phone, Mail, Shield, Car, FileText, MonitorPlay } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { apiRequest } from '../../api';
import { COURSE_IMAGES, formatHour, formatINR, type Course } from '../../types';
import { Button, ErrorBanner, Input, SafeImage, Select, Textarea, useToast } from '../../components/ui/Primitives';

const HERO_IMG = '/src/assets/images/firstgear_hero_driving_1797691833826.jpg';
const SIM_IMG = '/src/assets/images/firstgear_simulator_room_1797691836405.jpg';

function useSelectCourse() {
  const { user, setPendingIntent } = useAuth();
  const navigate = useNavigate();

  return (course: Course) => {
    setPendingIntent({ type: 'course', id: course.id, label: course.name });
    if (user) {
      navigate(`/app/courses?selected=${encodeURIComponent(course.id)}`);
    } else {
      navigate('/login?from=course');
    }
  };
}

export function HomePage() {
  const { bootstrap } = useAuth();
  const selectCourse = useSelectCourse();
  const featuredCourses = (bootstrap?.courses || []).filter((c) => !c.isPerLesson || c.code === 'REF-1HR').slice(0, 4);

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-blue-700 tracking-wide">
              Structured driving instruction · {formatHour(bootstrap?.school.operatingStartHour ?? 6)} to {formatHour(bootstrap?.school.operatingEndHour ?? 20)}
            </p>
            <h1 className="mt-3 text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 leading-[1.1] [text-wrap:balance]">
              Calm, methodical driver training from first lesson to road test.
            </h1>
            <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-xl">
              Learn scooter or dual-control car driving with scheduled slots, classroom theory, simulator drills, practice tests, and transparent RTO documentation tracking.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button size="lg" onClick={() => document.getElementById('courses-grid')?.scrollIntoView({ behavior: 'smooth' })}>
                Explore Training Packages
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Link
                to="/contact"
                className="text-sm font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4"
              >
                Submit an Enquiry
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <SafeImage
                src={HERO_IMG}
                alt="Learner driver practicing with instructor in a FirstGear training car"
                fallbackTitle="FirstGear Training Fleet"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Operating Specs Strip */}
      <section className="bg-slate-950 text-white">
        <div className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p className="text-xs text-slate-400">Daily Training Window</p>
            <p className="text-xl font-semibold font-mono tabular-nums mt-1">
              {formatHour(bootstrap?.school.operatingStartHour ?? 6)} – {formatHour(bootstrap?.school.operatingEndHour ?? 20)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Car Lesson Duration</p>
            <p className="text-xl font-semibold font-mono tabular-nums mt-1">
              {bootstrap?.school.carLessonMinutes ?? 45} Minutes
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Scooter Lesson Duration</p>
            <p className="text-xl font-semibold font-mono tabular-nums mt-1">
              {bootstrap?.school.scooterLessonMinutes ?? 30} Minutes
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Cancellation Window</p>
            <p className="text-xl font-semibold font-mono tabular-nums mt-1">
              {bootstrap?.school.cancellationWindowHours ?? 3} Hours Notice
            </p>
          </div>
        </div>
      </section>

      {/* Course Showcase */}
      <section id="courses-grid" className="max-w-7xl mx-auto px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900">Training & Courses</h2>
            <p className="text-sm text-slate-600 mt-2 max-w-xl">
              Browse packages without logging in. Select any course to sign in or register and continue directly to enrollment.
            </p>
          </div>
          <Link to="/courses" className="text-sm font-medium text-blue-700 hover:underline whitespace-nowrap">
            View all courses & pricing
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {featuredCourses.map((course) => (
            <div
              key={course.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                <SafeImage
                  src={COURSE_IMAGES[course.code] || HERO_IMG}
                  alt={course.name}
                  fallbackTitle={course.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <p className="text-xs text-slate-500">
                  {course.vehicleCategory === 'TWO_WHEELER' ? 'Two-Wheeler' : 'Car Training'} · {course.lessonCount} {course.lessonCount === 1 ? 'lesson' : 'lessons'} · {course.lessonDurationMinutes} min
                </p>
                <h3 className="text-lg font-semibold text-slate-900 mt-1">{course.name}</h3>
                <p className="text-xl font-semibold font-mono tabular-nums text-blue-800 mt-2">
                  {formatINR(course.price)}
                  {course.isPerLesson && <span className="text-xs font-sans font-normal text-slate-500"> / lesson</span>}
                </p>
                <ul className="mt-4 space-y-1.5 text-xs text-slate-600 flex-1">
                  {course.inclusions.slice(0, 3).map((inc, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
                <Button className="mt-5 w-full" onClick={() => selectCourse(course)}>
                  Select Course
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Simulator & Theory Highlight (Claim -> Proof Adjacency) */}
      <section className="bg-white border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <div className="aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <SafeImage
                src={SIM_IMG}
                alt="FirstGear driving simulator training bay"
                fallbackTitle="Driving Simulator Bay"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-6 space-y-5">
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
              Build clutch, steering, and hazard habits before entering heavy traffic.
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Car Learner and Car + Licence packages pair on-road instruction with classroom theory and four structured simulator sessions—tracked separately from your practical lesson allowance.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
              <div>
                <p className="text-sm font-semibold text-slate-900">10-Skill Progress Tracking</p>
                <p className="text-xs text-slate-600 mt-1">Steering, clutch, gear handling, reverse parking, hill start, traffic awareness, braking, and vehicle control.</p>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">Online LL Practice Tests</p>
                <p className="text-xs text-slate-600 mt-1">Unlimited timed road-sign and traffic-rule quizzes with explanations and attempt history.</p>
              </div>
            </div>
            <div className="pt-2">
              <Link to="/how-it-works" className="text-sm font-medium text-blue-700 hover:underline inline-flex items-center gap-1.5">
                See how enrollment and scheduling work
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Why Choose Us & How It Works Summary */}
      <section className="max-w-7xl mx-auto px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-900">01. Verified Admissions</p>
            <p className="text-sm text-slate-600">
              Public registration is separate from course admission. Office staff verify age eligibility and identity documents before practical drives begin.
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-900">02. Conflict-Free Scheduling</p>
            <p className="text-sm text-slate-600">
              Every lesson slot checks instructor availability, learner schedule, and vehicle safety clearance automatically at approval time.
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-900">03. Transparent Billing</p>
            <p className="text-sm text-slate-600">
              School fees, extra lessons, GST, and pass-through government RTO charges are itemized separately on every invoice and receipt.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export function CoursesPage() {
  const { bootstrap } = useAuth();
  const selectCourse = useSelectCourse();
  const [filter, setFilter] = useState<'ALL' | 'TWO_WHEELER' | 'CAR'>('ALL');

  const courses = (bootstrap?.courses || []).filter((c) => {
    if (filter === 'ALL') return true;
    return c.vehicleCategory === filter || c.vehicleCategory === 'BOTH';
  });

  return (
    <div className="max-w-7xl mx-auto px-6 py-14">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-slate-200">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Training & Courses</h1>
          <p className="text-sm text-slate-600 mt-2 max-w-2xl">
            Prices and inclusions are maintained directly by the driving school Owner. Select a package to continue through sign-in or registration.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(['ALL', 'TWO_WHEELER', 'CAR'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'ALL' ? 'All Packages' : tab === 'TWO_WHEELER' ? 'Two-Wheeler' : 'Car'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
        {courses.map((course) => (
          <div key={course.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-slate-100">
              <SafeImage
                src={COURSE_IMAGES[course.code] || HERO_IMG}
                alt={course.name}
                fallbackTitle={course.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col">
              <p className="text-xs text-slate-500">
                {course.code} · {course.lessonCount} {course.lessonCount === 1 ? 'lesson' : 'lessons'} · {course.lessonDurationMinutes} min each
              </p>
              <h2 className="text-xl font-semibold text-slate-900 mt-1">{course.name}</h2>
              <p className="text-2xl font-semibold font-mono tabular-nums text-blue-800 mt-2">
                {formatINR(course.price)}
                {course.isPerLesson && <span className="text-xs font-sans font-normal text-slate-500"> per lesson</span>}
              </p>
              <p className="text-sm text-slate-600 mt-3">{course.description}</p>
              <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                <p>Theory sessions: {course.theorySessions} · Simulator sessions: {course.simulatorSessions}</p>
                <p>Home pickup: {course.pickupAvailable ? 'Available' : 'Not included'} · Licence assistance: {course.includesLicenceAssistance ? 'Included' : 'Optional'}</p>
              </div>
              <ul className="mt-4 space-y-1.5 text-xs text-slate-700 flex-1">
                {course.inclusions.map((inc, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{inc}</span>
                  </li>
                ))}
              </ul>
              <Button className="mt-6 w-full" onClick={() => selectCourse(course)}>
                Choose {course.name}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ServicesPage() {
  const { setPendingIntent, user } = useAuth();
  const navigate = useNavigate();

  const services = [
    {
      id: 'srv-ll-assist',
      title: 'Learner’s Licence Documentation Assistance',
      icon: FileText,
      summary: 'Checklist guidance, document verification, and status tracking from LL application through expiry reminders. (No automated government portal submission claimed.)',
    },
    {
      id: 'srv-rto-test',
      title: 'RTO Driving Test Coordination',
      icon: Car,
      summary: 'Configurable 30-day waiting period checks, test slot scheduling records, assigned instructor, and school vehicle allocation on test day.',
    },
    {
      id: 'srv-sim-bay',
      title: 'Driving Simulator Sessions',
      icon: MonitorPlay,
      summary: 'Dedicated simulator training bays scheduled separately from practical road hours so learners build confidence with clutch, gears, and intersections.',
    },
    {
      id: 'srv-road-sign',
      title: 'Road-Sign & Theory Classes',
      icon: Shield,
      summary: 'Instructor-led road-sign sessions paired with unlimited online multiple-choice practice tests and explanations.',
    },
  ];

  const handleSelect = (id: string, label: string) => {
    setPendingIntent({ type: 'service', id, label });
    navigate(user ? '/app/courses' : '/login?from=service');
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-14">
      <div className="pb-8 border-b border-slate-200 max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Services</h1>
        <p className="text-sm text-slate-600 mt-2">
          Beyond practical driving hours, FirstGear coordinates classroom instruction, simulator practice, and transparent RTO documentation support.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
        {services.map((srv, idx) => {
          const Icon = srv.icon;
          return (
            <div key={srv.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-3 text-slate-900">
                  <Icon className="w-5 h-5 text-blue-700" />
                  <h2 className="text-lg font-semibold">0{idx + 1}. {srv.title}</h2>
                </div>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed">{srv.summary}</p>
              </div>
              <div className="mt-6">
                <Button variant="secondary" onClick={() => handleSelect(srv.id, srv.title)}>
                  Enquire / Proceed
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AboutPage() {
  const { bootstrap } = useAuth();
  return (
    <div className="max-w-5xl mx-auto px-6 py-14 space-y-10">
      <div className="pb-8 border-b border-slate-200">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">About FirstGear</h1>
        <p className="text-base text-slate-600 mt-3 max-w-2xl">
          {bootstrap?.school.schoolName || 'FirstGear Driving School'} combines patient, certified instructors with an organized digital system for scheduling, skill evaluation, vehicle safety, and learner progress.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-3">
          <h2 className="text-xl font-semibold text-slate-900">Safety-first fleet discipline</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Every vehicle tracks insurance, PUC, fitness certificates, odometer readings, and maintenance history. If an instructor reports a breakdown, the vehicle is automatically blocked from receiving new bookings until cleared by office staff or the owner.
          </p>
        </div>
        <div className="space-y-3">
          <h2 className="text-xl font-semibold text-slate-900">Structured learner progress</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Every completed practical lesson captures attendance, 10 driving skill categories, performance levels, and recommended next practice—preserved continuously even if your assigned instructor changes.
          </p>
        </div>
      </div>
    </div>
  );
}

export function WhyChooseUsPage() {
  const points = [
    ['01. Transparent fee separation', 'School tuition, additional lessons, GST, and government/RTO fees are always accounted for separately on invoices.'],
    ['02. Age & eligibility verification', 'Date of birth is validated against configurable vehicle category rules before practical lessons begin.'],
    ['03. Guaranteed conflict prevention', 'Instructor, vehicle, and learner schedules are double-checked at both request and approval time.'],
    ['04. Complete digital trail', 'Learners and parents track bookings, published skill assessments, practice scores, invoices, and RTO status online.'],
  ];
  return (
    <div className="max-w-5xl mx-auto px-6 py-14">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Why Choose FirstGear</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
        {points.map(([title, body]) => (
          <div key={title} className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">{body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HowItWorksPage() {
  const steps = [
    ['01. Explore & Enquire', 'Browse packages without logging in, or submit an enquiry for our office staff to review manually.'],
    ['02. Register & Upload Documents', 'Create your learner account, provide emergency/guardian details, and upload ID, address proof, photo, and LL (if available).'],
    ['03. Staff Verification & Enrollment', 'Office staff verify documents and age eligibility, then activate your chosen course package and enrollment agreement.'],
    ['04. Request Lessons & Track Progress', 'Request practical slots within operating hours. After approval and completion, view published skill assessments and credits.'],
    ['05. Theory, Simulator & RTO Test', 'Attend classroom theory/simulator sessions, take online practice tests, and track your RTO test schedule and outcome.'],
  ];
  return (
    <div className="max-w-4xl mx-auto px-6 py-14">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-900">How It Works</h1>
      <div className="mt-8 divide-y divide-slate-200 border border-slate-200 bg-white rounded-xl">
        {steps.map(([title, desc]) => (
          <div key={title} className="p-6">
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            <p className="text-sm text-slate-600 mt-1.5">{desc}</p>
          </div>
        ))}
      </div>
      <div className="mt-8">
        <Link to="/signup">
          <Button size="lg">Register as a Learner</Button>
        </Link>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { bootstrap } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    dob: '',
    preferredVehicle: 'CAR',
    courseId: '',
    llStatus: 'None',
    preferredTiming: '',
    pickupLocation: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiRequest('/public/enquiries', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setSubmitted(true);
      toast('Enquiry submitted successfully.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
      <div className="lg:col-span-5 space-y-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Contact Us</h1>
          <p className="text-sm text-slate-600 mt-2">
            Submit your training preference below. Our office staff follow up manually—no automated spam messages.
          </p>
        </div>
        <div className="space-y-4 text-sm text-slate-700 pt-4 border-t border-slate-200">
          <div className="flex items-start gap-3">
            <MapPin className="w-4 h-4 text-blue-700 mt-1 shrink-0" />
            <span>{bootstrap?.school.address}</span>
          </div>
          <div className="flex items-center gap-3">
            <Phone className="w-4 h-4 text-blue-700 shrink-0" />
            <span className="tabular-nums">{bootstrap?.school.phone}</span>
          </div>
          <div className="flex items-center gap-3">
            <Mail className="w-4 h-4 text-blue-700 shrink-0" />
            <span>{bootstrap?.school.email}</span>
          </div>
          <div className="flex items-center gap-3">
            <Clock className="w-4 h-4 text-blue-700 shrink-0" />
            <span className="tabular-nums">
              {formatHour(bootstrap?.school.operatingStartHour ?? 6)} – {formatHour(bootstrap?.school.operatingEndHour ?? 20)}
            </span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        {submitted ? (
          <div className="py-10 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h2 className="text-xl font-semibold text-slate-900">Enquiry received</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Thank you for contacting FirstGear. Our office staff have been notified and will reach out to you directly.
            </p>
            <div className="pt-4">
              <Button variant="secondary" onClick={() => { setSubmitted(false); setForm({ ...form, name: '', phone: '', email: '', notes: '' }); }}>
                Submit another enquiry
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Send an Enquiry</h2>
            {error && <ErrorBanner message={error} />}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Full Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Input label="Phone Number" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <Input label="Date of Birth" type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
              <Select label="Preferred Vehicle" value={form.preferredVehicle} onChange={(e) => setForm({ ...form, preferredVehicle: e.target.value })}>
                <option value="CAR">Car</option>
                <option value="TWO_WHEELER">Two-Wheeler</option>
                <option value="BOTH">Both</option>
              </Select>
              <Select label="Course Interest" value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })}>
                <option value="">Not sure yet</option>
                {(bootstrap?.courses || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({formatINR(c.price)})</option>
                ))}
              </Select>
              <Select label="Learner’s Licence Status" value={form.llStatus} onChange={(e) => setForm({ ...form, llStatus: e.target.value })}>
                <option value="None">None</option>
                <option value="Applied">Applied</option>
                <option value="Active">Active</option>
                <option value="Expired">Expired</option>
              </Select>
              <Input label="Preferred Timing" placeholder="e.g. Morning 7–9 AM" value={form.preferredTiming} onChange={(e) => setForm({ ...form, preferredTiming: e.target.value })} />
            </div>
            <Input label="Pickup Location (optional)" value={form.pickupLocation} onChange={(e) => setForm({ ...form, pickupLocation: e.target.value })} />
            <Textarea label="Notes or Questions" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <Button type="submit" disabled={submitting} size="lg">
              {submitting ? 'Submitting...' : 'Submit Enquiry'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
