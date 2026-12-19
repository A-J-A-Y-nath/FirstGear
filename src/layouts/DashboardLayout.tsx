import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  UserPlus,
  BookOpen,
  Calendar,
  ClipboardCheck,
  MonitorPlay,
  FileQuestion,
  FileBadge2,
  Car,
  IndianRupee,
  Wallet,
  BarChart3,
  Bell,
  LifeBuoy,
  ShieldCheck,
  Settings,
  ArrowLeftRight,
  ScrollText,
  LogOut,
  Menu,
  X,
  KeyRound,
  FileText,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import type { Role } from '../types';

interface NavEntry {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
}

const NAV_ENTRIES: NavEntry[] = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER'] },
  { to: '/app/enquiries', label: 'Enquiries & CRM', icon: UserPlus, roles: ['OWNER', 'STAFF'] },
  { to: '/app/learners', label: 'Learners & Admissions', icon: Users, roles: ['OWNER', 'STAFF', 'INSTRUCTOR'] },
  { to: '/app/courses', label: 'Courses & Pricing', icon: BookOpen, roles: ['OWNER', 'STAFF', 'LEARNER'] },
  { to: '/app/scheduling', label: 'Lesson Scheduling', icon: Calendar, roles: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER'] },
  { to: '/app/progress', label: 'Lessons & Progress', icon: ClipboardCheck, roles: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER'] },
  { to: '/app/theory-simulator', label: 'Theory & Simulator', icon: MonitorPlay, roles: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER'] },
  { to: '/app/practice-tests', label: 'Practice Tests', icon: FileQuestion, roles: ['OWNER', 'STAFF', 'LEARNER'] },
  { to: '/app/rto', label: 'RTO Management', icon: FileBadge2, roles: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER'] },
  { to: '/app/fleet', label: 'Vehicles & Fleet', icon: Car, roles: ['OWNER', 'STAFF', 'INSTRUCTOR'] },
  { to: '/app/finance', label: 'Invoices & Payments', icon: IndianRupee, roles: ['OWNER', 'STAFF', 'LEARNER'] },
  { to: '/app/payouts', label: 'Instructor Payouts', icon: Wallet, roles: ['OWNER', 'INSTRUCTOR'] },
  { to: '/app/reports', label: 'Reports & Analytics', icon: BarChart3, roles: ['OWNER'] },
  { to: '/app/support', label: 'Support Tickets', icon: LifeBuoy, roles: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER'] },
  { to: '/app/compliance', label: 'Compliance & Alerts', icon: ShieldCheck, roles: ['OWNER', 'STAFF'] },
  { to: '/app/users', label: 'Staff & Instructors', icon: Users, roles: ['OWNER'] },
  { to: '/app/imports', label: 'Import & Export', icon: ArrowLeftRight, roles: ['OWNER'] },
  { to: '/app/audit-logs', label: 'Audit Logs', icon: ScrollText, roles: ['OWNER'] },
  { to: '/app/settings', label: 'System Settings', icon: Settings, roles: ['OWNER'] },
  { to: '/app/notifications', label: 'Notifications', icon: Bell, roles: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER'] },
  { to: '/app/manual', label: 'User Manual (PDF)', icon: FileText, roles: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER'] },
  { to: '/app/account', label: 'My Account', icon: KeyRound, roles: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER'] },
];

const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Owner / Super Admin',
  STAFF: 'Office Staff',
  INSTRUCTOR: 'Instructor',
  LEARNER: 'Learner / Parent',
};

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, unreadNotifications } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!user) return null;
  const visibleNav = NAV_ENTRIES.filter((entry) => entry.roles.includes(user.role));
  const current = visibleNav.find((n) => location.pathname.startsWith(n.to));

  const handleSignOut = async () => {
    await logout();
    navigate('/');
  };

  const renderNavContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <Link to="/" className="font-display text-lg font-bold tracking-tight text-slate-900">
          FirstGear
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="px-5 py-3 border-b border-slate-100 shrink-0">
        <p className="text-xs font-medium text-slate-500">{ROLE_LABELS[user.role]}</p>
        <p className="text-sm font-semibold text-slate-900 truncate">{user.fullName}</p>
      </div>
      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-0.5">
        {visibleNav.map((item) => {
          const active = location.pathname === item.to;
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-50 text-blue-800 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1">{item.label}</span>
              {item.to === '/app/notifications' && unreadNotifications > 0 && (
                <span className="text-xs font-mono font-semibold text-blue-700 tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="p-3 border-t border-slate-200 shrink-0">
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 no-print">
        {renderNavContent()}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-64 h-full">{renderNavContent()}</div>
          <div className="flex-1 bg-slate-900/40" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>FirstGear</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-medium text-slate-900">{current?.label || 'Workspace'}</span>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/app/notifications"
              className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="ml-1 text-xs font-mono font-semibold text-blue-700 tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </Link>
            <Link
              to="/"
              className="hidden sm:inline-flex text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
            >
              Public Site
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
