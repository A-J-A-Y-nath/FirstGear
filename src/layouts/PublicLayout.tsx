import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { formatHour } from '../types';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { bootstrap, user } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/about', label: 'About' },
    { to: '/courses', label: 'Courses' },
    { to: '/services', label: 'Services' },
    { to: '/contact', label: 'Contact' },
  ];

  const portalPath = user
    ? user.role === 'OWNER'
      ? '/app/dashboard'
      : user.role === 'STAFF'
        ? '/app/dashboard'
        : user.role === 'INSTRUCTOR'
          ? '/app/dashboard'
          : '/app/dashboard'
    : '/login';

  return (
    <div className="min-h-screen flex flex-col firstgear-doodle-bg text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            FirstGear
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            {navItems.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`transition-colors whitespace-nowrap shrink-0 hover:text-slate-900 ${
                    active ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-700' : ''
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={portalPath}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Open Portal' : 'Sign In'}
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-6 py-4 space-y-3">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-sm font-medium text-slate-700 hover:text-slate-900"
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-slate-100 flex items-center gap-3">
              <Link
                to={portalPath}
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                {user ? 'Open Portal' : 'Sign In'}
              </Link>
              {!user && (
                <Link
                  to="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="text-sm font-medium text-blue-700 hover:underline"
                >
                  Register as Learner
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-slate-950 text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <p className="font-display text-lg font-bold text-white">
              {bootstrap?.school.schoolName || 'FirstGear Driving School'}
            </p>
            <p className="text-sm text-slate-400 max-w-md">
              {bootstrap?.school.tagline || 'Structured two-wheeler, car, and licence training.'}
            </p>
            <p className="text-xs text-slate-400">
              {bootstrap?.school.address}
            </p>
          </div>
          <div className="space-y-2.5 text-sm">
            <p className="text-xs font-semibold text-white tracking-wide">Academy</p>
            <Link to="/about" className="block text-slate-400 hover:text-white">About Us</Link>
            <Link to="/courses" className="block text-slate-400 hover:text-white">Training & Courses</Link>
            <Link to="/services" className="block text-slate-400 hover:text-white">Services</Link>
            <Link to="/why-choose-us" className="block text-slate-400 hover:text-white">Why Choose Us</Link>
            <Link to="/how-it-works" className="block text-slate-400 hover:text-white">How It Works</Link>
            <Link to="/manual" className="block text-slate-400 hover:text-white">User Manual (PDF)</Link>
          </div>
          <div className="space-y-2.5 text-sm">
            <p className="text-xs font-semibold text-white tracking-wide">Contact & Access</p>
            <p className="text-slate-400 tabular-nums">{bootstrap?.school.phone}</p>
            <p className="text-slate-400">{bootstrap?.school.email}</p>
            <p className="text-xs text-slate-400 tabular-nums">
              Operating hours:{' '}
              {formatHour(bootstrap?.school.operatingStartHour ?? 6)} –{' '}
              {formatHour(bootstrap?.school.operatingEndHour ?? 20)}
            </p>
            <div className="pt-2 flex items-center gap-4 text-xs">
              <Link to="/login" className="text-white hover:underline">Sign In</Link>
              <Link to="/signup" className="text-blue-400 hover:underline">Learner Signup</Link>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-800/80 px-6 py-4">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <span>© {new Date().getFullYear()} {bootstrap?.school.schoolName || 'FirstGear Driving School'}. All rights reserved.</span>
            <span>Online-only driving school management portal.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
