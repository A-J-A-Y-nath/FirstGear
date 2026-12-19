import {Navigate, Route, Routes} from 'react-router-dom';
import {ProtectedRoute} from '../auth/ProtectedRoute';
import {RoleGuard} from '../auth/RoleGuard';
import {useAuth} from '../auth/useAuth';
import {getHomePathForRole} from '../config/roles';
import {AppShell} from '../layouts/AppShell';
import {AdminDashboardPage} from '../modules/admin/AdminDashboardPage';
import {AdminUsersPage} from '../modules/admin/AdminUsersPage';
import {InstructorDashboardPage} from '../modules/instructor/InstructorDashboardPage';
import {LearnerParentDashboardPage} from '../modules/learner_parent/LearnerParentDashboardPage';
import {PracticeTestsPage} from '../modules/learner_parent/PracticeTestsPage';
import {OfficeStaffDashboardPage} from '../modules/office_staff/OfficeStaffDashboardPage';
import {InstructorsPage} from '../modules/scheduling_fleet/InstructorsPage';
import {LearnerAvailabilityPage} from '../modules/scheduling_fleet/LearnerAvailabilityPage';
import {SchedulingCalendarPage} from '../modules/scheduling_fleet/SchedulingCalendarPage';
import {VehiclesPage} from '../modules/scheduling_fleet/VehiclesPage';
import {CoursesPage} from '../modules/student_enrollment/CoursesPage';
import {DocumentsPage} from '../modules/student_enrollment/DocumentsPage';
import {EnquiriesPage} from '../modules/student_enrollment/EnquiriesPage';
import {EnquiryDetailPage} from '../modules/student_enrollment/EnquiryDetailPage';
import {EnrollmentsPage} from '../modules/student_enrollment/EnrollmentsPage';
import {LearnerDetailPage} from '../modules/student_enrollment/LearnerDetailPage';
import {LearnerSelfPortalPage} from '../modules/student_enrollment/LearnerSelfPortalPage';
import {LearnersPage} from '../modules/student_enrollment/LearnersPage';
import {AccountPage} from '../pages/AccountPage';
import {LoginPage} from '../pages/LoginPage';
import {ModulePlaceholderPage} from '../pages/ModulePlaceholderPage';
import {NotFoundPage} from '../pages/NotFoundPage';
import {UnauthorizedPage} from '../pages/UnauthorizedPage';
import {UserRole} from '../types/auth';

function RoleHomeRedirect() {
  const {user, isAuthenticated, isInitializing} = useAuth();
  if (isInitializing) return null;
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomePathForRole(user.role)} replace />;
}

/**
 * Central application route registry.
 * Protected routes enforce authentication AND role-based access control on direct URL entry.
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<RoleHomeRedirect />} />

      {/* Authenticated shell */}
      <Route
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route path="/account" element={<AccountPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        {/* Developer 1: Admin / Owner */}
        <Route
          path="/admin/dashboard"
          element={
            <RoleGuard allowedRoles={[UserRole.ADMIN_OWNER]}>
              <AdminDashboardPage />
            </RoleGuard>
          }
        />
        <Route
          path="/admin/users"
          element={
            <RoleGuard allowedRoles={[UserRole.ADMIN_OWNER]}>
              <AdminUsersPage />
            </RoleGuard>
          }
        />
        <Route
          path="/admin/courses"
          element={
            <RoleGuard allowedRoles={[UserRole.ADMIN_OWNER]}>
              <CoursesPage />
            </RoleGuard>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <RoleGuard allowedRoles={[UserRole.ADMIN_OWNER]}>
              <ModulePlaceholderPage
                title="Reports & Analytics"
                description="Financial summaries, instructor utilization, and learner pass-rate reporting."
                owner="Developer 1 · Admin Module"
                modulePath="frontend/src/modules/admin"
                backPath="/admin/dashboard"
              />
            </RoleGuard>
          }
        />

        {/* Developer 2: Office Staff */}
        <Route
          path="/office-staff/dashboard"
          element={
            <RoleGuard allowedRoles={[UserRole.OFFICE_STAFF, UserRole.ADMIN_OWNER]}>
              <OfficeStaffDashboardPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office-staff/registrations"
          element={
            <RoleGuard allowedRoles={[UserRole.OFFICE_STAFF, UserRole.ADMIN_OWNER]}>
              <LearnersPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office-staff/learners"
          element={
            <RoleGuard allowedRoles={[UserRole.OFFICE_STAFF, UserRole.ADMIN_OWNER]}>
              <LearnersPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office-staff/learners/:learnerId"
          element={
            <RoleGuard allowedRoles={[UserRole.OFFICE_STAFF, UserRole.ADMIN_OWNER]}>
              <LearnerDetailPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office-staff/enquiries"
          element={
            <RoleGuard allowedRoles={[UserRole.OFFICE_STAFF, UserRole.ADMIN_OWNER]}>
              <EnquiriesPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office-staff/enquiries/:enquiryId"
          element={
            <RoleGuard allowedRoles={[UserRole.OFFICE_STAFF, UserRole.ADMIN_OWNER]}>
              <EnquiryDetailPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office-staff/enrollments"
          element={
            <RoleGuard allowedRoles={[UserRole.OFFICE_STAFF, UserRole.ADMIN_OWNER]}>
              <EnrollmentsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office-staff/courses"
          element={
            <RoleGuard allowedRoles={[UserRole.OFFICE_STAFF, UserRole.ADMIN_OWNER]}>
              <CoursesPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office-staff/documents"
          element={
            <RoleGuard allowedRoles={[UserRole.OFFICE_STAFF, UserRole.ADMIN_OWNER]}>
              <DocumentsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office-staff/bookings"
          element={
            <RoleGuard allowedRoles={[UserRole.OFFICE_STAFF, UserRole.ADMIN_OWNER]}>
              <SchedulingCalendarPage />
            </RoleGuard>
          }
        />
        <Route
          path="/scheduling/calendar"
          element={
            <RoleGuard
              allowedRoles={[
                UserRole.ADMIN_OWNER,
                UserRole.OFFICE_STAFF,
                UserRole.INSTRUCTOR,
                UserRole.LEARNER_PARENT,
              ]}
            >
              <SchedulingCalendarPage />
            </RoleGuard>
          }
        />
        <Route
          path="/scheduling/availability"
          element={
            <RoleGuard
              allowedRoles={[UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.LEARNER_PARENT]}
            >
              <LearnerAvailabilityPage />
            </RoleGuard>
          }
        />
        <Route
          path="/scheduling/instructors"
          element={
            <RoleGuard
              allowedRoles={[UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.INSTRUCTOR]}
            >
              <InstructorsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/scheduling/vehicles"
          element={
            <RoleGuard
              allowedRoles={[UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.INSTRUCTOR]}
            >
              <VehiclesPage />
            </RoleGuard>
          }
        />
        <Route
          path="/office-staff/payments"
          element={
            <RoleGuard allowedRoles={[UserRole.OFFICE_STAFF, UserRole.ADMIN_OWNER]}>
              <ModulePlaceholderPage
                title="Payments"
                description="Fee collection records, receipts, and balance reconciliation."
                owner="Developer 2 · Office Staff Module"
                modulePath="frontend/src/modules/office_staff"
                backPath="/office-staff/dashboard"
              />
            </RoleGuard>
          }
        />

        {/* Developer 3: Instructor */}
        <Route
          path="/instructor/dashboard"
          element={
            <RoleGuard allowedRoles={[UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER]}>
              <InstructorDashboardPage />
            </RoleGuard>
          }
        />
        <Route
          path="/instructor/schedule"
          element={
            <RoleGuard allowedRoles={[UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER]}>
              <SchedulingCalendarPage />
            </RoleGuard>
          }
        />
        <Route
          path="/instructor/learners"
          element={
            <RoleGuard allowedRoles={[UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER]}>
              <LearnersPage />
            </RoleGuard>
          }
        />
        <Route
          path="/instructor/learners/:learnerId"
          element={
            <RoleGuard allowedRoles={[UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER]}>
              <LearnerDetailPage />
            </RoleGuard>
          }
        />
        <Route
          path="/instructor/lessons"
          element={
            <RoleGuard allowedRoles={[UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER]}>
              <ModulePlaceholderPage
                title="Lesson Logs"
                description="Attendance tracking, completed hours, and driving assessment notes."
                owner="Developer 3 · Instructor Module"
                modulePath="frontend/src/modules/instructor"
                backPath="/instructor/dashboard"
              />
            </RoleGuard>
          }
        />

        {/* Developer 4: Learner / Parent (shared single role) */}
        <Route
          path="/learner-parent/dashboard"
          element={
            <RoleGuard allowedRoles={[UserRole.LEARNER_PARENT, UserRole.ADMIN_OWNER]}>
              <LearnerParentDashboardPage />
            </RoleGuard>
          }
        />
        <Route
          path="/learner-parent/courses"
          element={
            <RoleGuard allowedRoles={[UserRole.LEARNER_PARENT, UserRole.ADMIN_OWNER]}>
              <LearnerSelfPortalPage />
            </RoleGuard>
          }
        />
        <Route
          path="/learner-parent/lessons"
          element={
            <RoleGuard allowedRoles={[UserRole.LEARNER_PARENT, UserRole.ADMIN_OWNER]}>
              <SchedulingCalendarPage />
            </RoleGuard>
          }
        />
        <Route
          path="/learner-parent/progress"
          element={
            <RoleGuard allowedRoles={[UserRole.LEARNER_PARENT, UserRole.ADMIN_OWNER]}>
              <ModulePlaceholderPage
                title="Learning Progress"
                description="Driving skill milestones, completed hours, and road-test readiness."
                owner="Developer 4 · Learner/Parent Module"
                modulePath="frontend/src/modules/learner_parent"
                backPath="/learner-parent/dashboard"
              />
            </RoleGuard>
          }
        />
                <Route
          path="/learner-parent/practice-tests"
          element={
            <RoleGuard
              allowedRoles={[
                UserRole.LEARNER_PARENT,
                UserRole.OFFICE_STAFF,
                UserRole.ADMIN_OWNER,
              ]}
            >
              <PracticeTestsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/learner-parent/payments"
          element={
            <RoleGuard allowedRoles={[UserRole.LEARNER_PARENT, UserRole.ADMIN_OWNER]}>
              <ModulePlaceholderPage
                title="Payments"
                description="Fee statements, invoices, and payment receipts."
                owner="Developer 4 · Learner/Parent Module"
                modulePath="frontend/src/modules/learner_parent"
                backPath="/learner-parent/dashboard"
              />
            </RoleGuard>
          }
        />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
