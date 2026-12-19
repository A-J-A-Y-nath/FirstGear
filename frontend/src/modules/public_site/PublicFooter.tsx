import {Link} from 'react-router-dom';
import {Clock, Mail, MapPin, Phone} from 'lucide-react';
import {BrandLogo} from '../../components/ui';

export function PublicFooter() {
  return (
    <footer className="bg-[#2A1438] text-[#E8DDF0]">
      <div className="mx-auto max-w-7xl px-6 py-14 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <BrandLogo variant="light" />
            <p className="text-sm leading-relaxed text-[#D8C7E5] max-w-xs">
              Modern, structured driver training in Pune — combining dual-control safety,
              certified instructors, and end-to-end RTO licence support.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold tracking-wide text-white uppercase">Explore</h3>
            <ul className="space-y-2 text-sm text-[#D8C7E5]">
              <li>
                <Link to="/" className="hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white transition-colors">
                  About FirstGear
                </Link>
              </li>
              <li>
                <Link to="/training" className="hover:text-white transition-colors">
                  Training Programs
                </Link>
              </li>
              <li>
                <Link to="/services" className="hover:text-white transition-colors">
                  Services
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold tracking-wide text-white uppercase">Account</h3>
            <ul className="space-y-2 text-sm text-[#D8C7E5]">
              <li>
                <Link to="/login" className="hover:text-white transition-colors">
                  Student &amp; Staff Login
                </Link>
              </li>
              <li>
                <Link to="/signup" className="hover:text-white transition-colors">
                  Learner / Parent Sign Up
                </Link>
              </li>
              <li className="text-xs text-[#B8A0CB] pt-1 leading-relaxed">
                Learner and parent share one unified account, progress view, and dashboard.
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold tracking-wide text-white uppercase">Contact</h3>
            <ul className="space-y-2.5 text-sm text-[#D8C7E5]">
              <li className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 shrink-0 mt-0.5 text-[#A569BD]" aria-hidden="true" />
                <span>FC Road, Shivajinagar, Pune, Maharashtra 411004</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-[#A569BD]" aria-hidden="true" />
                <a href="tel:+912041234567" className="hover:text-white transition-colors">
                  +91 20 4123 4567
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-[#A569BD]" aria-hidden="true" />
                <a href="mailto:hello@firstgeardriving.in" className="hover:text-white transition-colors">
                  hello@firstgeardriving.in
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 shrink-0 text-[#A569BD]" aria-hidden="true" />
                <span>Mon–Sun · 6:00 AM – 8:00 PM</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-[#B8A0CB] sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {new Date().getFullYear()} FirstGear Driving School, Pune. All rights reserved.</p>
          <p>12 Dual-Control Cars &middot; 6 Scooters &middot; 10 Certified Instructors</p>
        </div>
      </div>
    </footer>
  );
}
