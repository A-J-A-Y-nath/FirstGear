import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ToastProvider, LoadingSkeleton } from './components/ui/Primitives';
import { PublicLayout } from './layouts/PublicLayout';
import { DashboardLayout } from './layouts/DashboardLayout';
import {
  AboutPage,
  ContactPage,
  CoursesPage,
  HomePage,
  HowItWorksPage,
  ServicesPage,
  WhyChooseUsPage,
} from './pages/public/PublicPages';
import { LoginPage, SignupPage } from './pages/public/AuthPages';
import { DashboardPage } from './pages/app/DashboardPage';
import { EnquiriesPage } from './pages/app/EnquiriesPage';
import { CoursesAdminPage, LearnersPage } from './pages/app/LearnersCoursesPages';
import { FleetPage, ProgressPage, SchedulingPage, TheorySimulatorPage } from './pages/app/SchedulingFleetPages';
import { PracticeTestsPage, RtoPage } from './pages/app/LearningRtoPages';
import { FinancePage, PayoutsPage, ReportsPage } from './pages/app/FinanceReportsPages';
import {
  AccountPage,
  AuditLogsPage,
  CompliancePage,
  ImportsPage,
  NotificationsPage,
  SettingsPage,
  SupportPage,
  UsersPage,
} from './pages/app/AdminSupportPages';
import { UserManualPage } from './pages/app/UserManualPage';
import type { Role } from './types';

function Protected({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: Role[];
}) {
  const { user, loadingBootstrap } = useAuth();
  if (loadingBootstrap) {
    return (
      <div className="p-8 max-w-4xl mx-auto">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/app/dashboard" replace />;
  }
  return <DashboardLayout>{children}</DashboardLayout>;
}

function PublicWrap({ children }: { children: React.ReactNode }) {
  return <PublicLayout>{children}</PublicLayout>;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Website */}
            <Route path="/" element={<PublicWrap><HomePage /></PublicWrap>} />
            <Route path="/about" element={<PublicWrap><AboutPage /></PublicWrap>} />
            <Route path="/courses" element={<PublicWrap><CoursesPage /></PublicWrap>} />
            <Route path="/services" element={<PublicWrap><ServicesPage /></PublicWrap>} />
            <Route path="/why-choose-us" element={<PublicWrap><WhyChooseUsPage /></PublicWrap>} />
            <Route path="/how-it-works" element={<PublicWrap><HowItWorksPage /></PublicWrap>} />
            <Route path="/contact" element={<PublicWrap><ContactPage /></PublicWrap>} />
            <Route path="/login" element={<PublicWrap><LoginPage /></PublicWrap>} />
            <Route path="/signup" element={<PublicWrap><SignupPage /></PublicWrap>} />
            <Route path="/manual" element={<PublicWrap><div className="max-w-7xl mx-auto px-6 py-10"><UserManualPage /></div></PublicWrap>} />

            {/* Authenticated Role-Protected Portal */}
            <Route path="/app/dashboard" element={<Protected><DashboardPage /></Protected>} />
            <Route path="/app/enquiries" element={<Protected roles={['OWNER', 'STAFF']}><EnquiriesPage /></Protected>} />
            <Route path="/app/learners" element={<Protected roles={['OWNER', 'STAFF', 'INSTRUCTOR']}><LearnersPage /></Protected>} />
            <Route path="/app/courses" element={<Protected roles={['OWNER', 'STAFF', 'LEARNER']}><CoursesAdminPage /></Protected>} />
            <Route path="/app/scheduling" element={<Protected><SchedulingPage /></Protected>} />
            <Route path="/app/progress" element={<Protected><ProgressPage /></Protected>} />
            <Route path="/app/theory-simulator" element={<Protected><TheorySimulatorPage /></Protected>} />
            <Route path="/app/practice-tests" element={<Protected roles={['OWNER', 'STAFF', 'LEARNER']}><PracticeTestsPage /></Protected>} />
            <Route path="/app/rto" element={<Protected><RtoPage /></Protected>} />
            <Route path="/app/fleet" element={<Protected roles={['OWNER', 'STAFF', 'INSTRUCTOR']}><FleetPage /></Protected>} />
            <Route path="/app/finance" element={<Protected roles={['OWNER', 'STAFF', 'LEARNER']}><FinancePage /></Protected>} />
            <Route path="/app/payouts" element={<Protected roles={['OWNER', 'INSTRUCTOR']}><PayoutsPage /></Protected>} />
            <Route path="/app/reports" element={<Protected roles={['OWNER']}><ReportsPage /></Protected>} />
            <Route path="/app/support" element={<Protected><SupportPage /></Protected>} />
            <Route path="/app/compliance" element={<Protected roles={['OWNER', 'STAFF']}><CompliancePage /></Protected>} />
            <Route path="/app/users" element={<Protected roles={['OWNER']}><UsersPage /></Protected>} />
            <Route path="/app/imports" element={<Protected roles={['OWNER']}><ImportsPage /></Protected>} />
            <Route path="/app/audit-logs" element={<Protected roles={['OWNER']}><AuditLogsPage /></Protected>} />
            <Route path="/app/settings" element={<Protected roles={['OWNER']}><SettingsPage /></Protected>} />
            <Route path="/app/notifications" element={<Protected><NotificationsPage /></Protected>} />
            <Route path="/app/manual" element={<Protected><UserManualPage /></Protected>} />
            <Route path="/app/account" element={<Protected><AccountPage /></Protected>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
