import {useState, type FormEvent} from 'react';
import {CheckCircle2, Clock, Mail, MapPin, Phone} from 'lucide-react';
import {Button, Card, Input, Select} from '../../components/ui';
import {CONTACT_INFO} from './content';

export function ContactPage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [interest, setInterest] = useState('car_training');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="bg-[#FAF7FC] py-14 lg:py-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-8 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6E3481]">
            Contact Us
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-[#2A1438]">
            Talk to the FirstGear office team
          </h1>
          <p className="text-base text-[#5F4770]">
            Questions about timings, home pickup, woman instructors, or RTO paperwork? Reach us
            directly or leave a callback note.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            {[
              {icon: MapPin, label: 'Office Address', value: CONTACT_INFO.address},
              {icon: Phone, label: 'Phone / WhatsApp', value: CONTACT_INFO.phone},
              {icon: Mail, label: 'Email', value: CONTACT_INFO.email},
              {icon: Clock, label: 'Training Hours', value: CONTACT_INFO.hours},
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.label} className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6ECFA] text-[#6E3481]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#6E5780]">
                      {item.label}
                    </p>
                    <p className="text-sm font-medium text-[#2A1438]">{item.value}</p>
                  </div>
                </Card>
              );
            })}
          </div>

          <Card className="lg:col-span-7 p-7 sm:p-8">
            {submitted ? (
              <div className="flex flex-col items-start gap-4 py-8">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F0FDF4] text-[#166534]">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-[#2A1438]">Callback request noted</h2>
                  <p className="text-sm text-[#5F4770]">
                    Thanks, {name}. You can also call us directly at {CONTACT_INFO.phone} between
                    6:00 AM and 8:00 PM, or create an account to enroll online immediately.
                  </p>
                </div>
                <Button variant="outline" onClick={() => setSubmitted(false)}>
                  Send another message
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1 pb-1">
                  <h2 className="text-xl font-bold text-[#2A1438]">Request a callback</h2>
                  <p className="text-xs text-[#6E5780]">
                    We respond during office hours (Mon–Sun, 6:00 AM – 8:00 PM).
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Full name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Priya Deshmukh"
                  />
                  <Input
                    label="Phone number"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <Select
                  label="Interested in"
                  value={interest}
                  onChange={(e) => setInterest(e.target.value)}
                  options={[
                    {label: 'Car Driving Training', value: 'car_training'},
                    {label: 'Two-Wheeler Training', value: 'two_wheeler'},
                    {label: "Learner's Licence Assistance", value: 'licence_assistance'},
                    {label: 'Driving Test Preparation', value: 'test_prep'},
                    {label: 'Refresher Driving Courses', value: 'refresher'},
                    {label: 'Trial Lesson', value: 'trial_lesson'},
                  ]}
                />
                <div className="space-y-1.5">
                  <label htmlFor="contact-msg" className="block text-sm font-medium text-[#3A1B4C]">
                    Message (optional)
                  </label>
                  <textarea
                    id="contact-msg"
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Preferred morning/evening timing, pickup area, or questions..."
                    className="w-full rounded-lg border border-[#D8C7E5] bg-white px-3.5 py-2.5 text-sm text-[#2A1438] placeholder:text-[#9683A4] focus:border-[#6E3481] focus:outline-none focus:ring-2 focus:ring-[#6E3481]/15"
                  />
                </div>
                <Button type="submit" size="lg" className="w-full sm:w-auto">
                  Request Callback
                </Button>
              </form>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
