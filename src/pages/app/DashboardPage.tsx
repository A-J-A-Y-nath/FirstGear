import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Database } from 'lucide-react';
import { apiRequest } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { formatINR } from '../../types';
import {
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  LoadingSkeleton,
  MetricTile,
  PageHeader,
  StatusText,
  useToast,
} from '../../components/ui/Primitives';

interface DashboardPayload {
  role: string;
  metrics: Record<string, number | string | null>;
  rtoStatus?: string;
  todayBookings?: Array<{ id: string; date: string; startTime: string; endTime: string; status: string }>;
  todaySchedule?: Array<{
    id: string;
    date: string;
    startTime: string;
    endTime: string;
    status: string;
    learnerName: string;
    vehicleRegistration: string;
  }>;
  pendingRegistrations?: number;
  pendingRefunds?: number;
}

export function DashboardPage() {
  const { user, bootstrap, refreshBootstrap, learnerProfile, eligibility } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmDemo, setConfirmDemo] = useState<'load' | 'clear' | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DashboardPayload>('/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleDemoAction = async (mode: 'load' | 'clear') => {
    try {
      if (mode === 'load') {
        const res = await apiRequest<{ added: string }>('/admin/demo-seed', { method: 'POST' });
        toast(res.added, 'success');
      } else {
        const res = await apiRequest<{ removedCount: number }>('/admin/demo-clear', { method: 'POST' });
        toast(`Removed ${res.removedCount} demo record(s).`, 'success');
      }
      await refreshBootstrap();
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Demo data operation failed.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;
  if (error) return <ErrorBanner message={error} />;
  const m = data?.metrics || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${user?.role === 'OWNER' ? 'Owner' : user?.role === 'STAFF' ? 'Office Staff' : user?.role === 'INSTRUCTOR' ? 'Instructor' : 'Learner'} Dashboard`}
        description="Live operational snapshot pulled directly from the FirstGear server database."
        actions={
          user?.role === 'OWNER' && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmDemo(bootstrap?.demoSeeded ? 'clear' : 'load')}
            >
              <Database className="w-3.5 h-3.5" />
              {bootstrap?.demoSeeded ? 'Remove Demo Data' : 'Load Demo Data'}
            </Button>
          )
        }
      />

      {user?.role === 'OWNER' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricTile label="Total Learners" value={m.totalLearners ?? 0} subtext={`${data?.pendingRegistrations ?? 0} pending approval`} />
            <MetricTile label="Enquiries" value={m.totalEnquiries ?? 0} />
            <MetricTile label="Active Enrollments" value={m.activeEnrollments ?? 0} />
            <MetricTile label="Total Bookings" value={m.totalBookings ?? 0} subtext={`${m.pendingBookings ?? 0} awaiting approval`} />
            <MetricTile label="School Revenue" value={formatINR(Number(m.schoolRevenue || 0))} subtext="Excludes govt/RTO pass-through" />
            <MetricTile label="Vehicle Expenses" value={formatINR(Number(m.vehicleExpenses || 0))} />
            <MetricTile label="Outstanding Fees" value={formatINR(Number(m.outstandingFees || 0))} />
            <MetricTile label="Upcoming RTO Tests" value={m.upcomingRtoTests ?? 0} />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricTile label="Active Instructors" value={m.instructors ?? 0} />
            <MetricTile label="Fleet Vehicles" value={m.vehicles ?? 0} />
            <MetricTile label="Document Expiries" value={m.expiryAlerts ?? 0} subtext="Within warning window" />
            <MetricTile label="Open Complaints" value={m.openComplaints ?? 0} subtext={`${data?.pendingRefunds ?? 0} refund request(s)`} />
          </div>
          <Card className="p-6">
            <h2 className="text-sm font-semibold text-slate-900">Quick Actions</h2>
            <div className="flex flex-wrap gap-3 mt-4">
              <Link to="/app/users"><Button variant="secondary" size="sm">Manage Staff & Instructors</Button></Link>
              <Link to="/app/courses"><Button variant="secondary" size="sm">Edit Courses & Pricing</Button></Link>
              <Link to="/app/reports"><Button variant="secondary" size="sm">View Business Reports</Button></Link>
              <Link to="/app/settings"><Button variant="secondary" size="sm">System & GST Settings</Button></Link>
              <Link to="/app/audit-logs"><Button variant="secondary" size="sm">Audit Logs</Button></Link>
            </div>
          </Card>
        </>
      )}

      {user?.role === 'STAFF' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <MetricTile label="New Enquiries" value={m.newEnquiries ?? 0} />
            <MetricTile label="Pending Registrations" value={m.pendingRegistrations ?? 0} />
            <MetricTile label="Booking Requests" value={m.bookingRequests ?? 0} />
            <MetricTile label="Today’s Lessons" value={m.todaySchedules ?? 0} />
            <MetricTile label="Today’s Collections" value={formatINR(Number(m.todayCollections || 0))} />
            <MetricTile label="Pending Documents" value={m.pendingDocs ?? 0} />
            <MetricTile label="Active RTO Tasks" value={m.rtoTasks ?? 0} />
            <MetricTile label="Overdue Follow-ups" value={m.overdueFollowUps ?? 0} />
            <MetricTile label="Open Complaints" value={m.openComplaints ?? 0} />
            <MetricTile label="Expiry Alerts" value={m.expiryAlerts ?? 0} />
          </div>
          <Card className="p-6">
            <h2 className="text-sm font-semibold text-slate-900">Daily Operations</h2>
            <div className="flex flex-wrap gap-3 mt-4">
              <Link to="/app/enquiries"><Button variant="secondary" size="sm">Manage Enquiries</Button></Link>
              <Link to="/app/learners"><Button variant="secondary" size="sm">Verify Registrations</Button></Link>
              <Link to="/app/scheduling"><Button variant="secondary" size="sm">Approve Bookings</Button></Link>
              <Link to="/app/finance"><Button variant="secondary" size="sm">Record Payment / Invoice</Button></Link>
              <Link to="/app/compliance"><Button variant="secondary" size="sm">Review Expiries</Button></Link>
            </div>
          </Card>
        </>
      )}

      {user?.role === 'INSTRUCTOR' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            <MetricTile label="Today’s Lessons" value={m.todayLessons ?? 0} />
            <MetricTile label="Upcoming Lessons" value={m.upcomingLessons ?? 0} />
            <MetricTile label="Assigned Learners" value={m.assignedLearners ?? 0} />
            <MetricTile label="Pending Lesson Records" value={m.pendingLessonRecords ?? 0} />
            <MetricTile label="Upcoming RTO Tests" value={m.upcomingRtoTests ?? 0} />
            <MetricTile label="Completed Records" value={m.completedRecords ?? 0} />
          </div>
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900">Today’s Schedule</h2>
              <Link to="/app/fleet" className="text-xs font-medium text-blue-700 hover:underline">Report Vehicle Breakdown</Link>
            </div>
            {(data?.todaySchedule || []).length === 0 ? (
              <p className="text-sm text-slate-500">No lessons scheduled for today.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 pr-4">Time</th>
                      <th className="py-2 pr-4">Learner</th>
                      <th className="py-2 pr-4">Vehicle</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.todaySchedule || []).map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-4 font-mono tabular-nums">{row.startTime}–{row.endTime}</td>
                        <td className="py-2.5 pr-4">{row.learnerName}</td>
                        <td className="py-2.5 pr-4 font-mono">{row.vehicleRegistration}</td>
                        <td className="py-2.5"><StatusText status={row.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {user?.role === 'LEARNER' && (
        <>
          {learnerProfile && learnerProfile.registrationStatus !== 'Approved' && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-sm text-amber-900">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Registration status: {learnerProfile.registrationStatus}</p>
                <p className="text-xs mt-1">
                  {learnerProfile.registrationStatus === 'Rejected'
                    ? `Reason: ${learnerProfile.rejectionReason || 'Contact office staff for details.'}`
                    : 'Your account awaits document verification and approval by Office Staff before practical lesson bookings open.'}
                </p>
              </div>
            </div>
          )}
          {eligibility?.warnings && eligibility.warnings.length > 0 && (
            <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 space-y-1">
              {eligibility.warnings.map((w, i) => <p key={i}>{w}</p>)}
            </div>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricTile label="Enrolled Courses" value={m.enrolledCourses ?? 0} />
            <MetricTile label="Completed Lessons" value={m.completedLessons ?? 0} />
            <MetricTile label="Remaining Lessons" value={m.remainingLessons ?? 0} />
            <MetricTile label="Upcoming Bookings" value={m.upcomingBookings ?? 0} />
            <MetricTile label="Theory / Simulator" value={m.theorySessions ?? 0} />
            <MetricTile label="Practice Attempts" value={m.practiceAttempts ?? 0} subtext={m.bestPracticeScore !== null && m.bestPracticeScore !== undefined ? `Best: ${m.bestPracticeScore}%` : 'No attempts yet'} />
            <MetricTile label="RTO Status" value={data?.rtoStatus || 'Not Started'} />
            <MetricTile label="Outstanding Balance" value={formatINR(Number(m.outstandingBalance || 0))} />
          </div>
          <Card className="p-6">
            <h2 className="text-sm font-semibold text-slate-900">Learner Quick Links</h2>
            <div className="flex flex-wrap gap-3 mt-4">
              <Link to="/app/courses"><Button variant="secondary" size="sm">Courses & Enrollment</Button></Link>
              <Link to="/app/scheduling"><Button variant="secondary" size="sm">Request Lesson Slot</Button></Link>
              <Link to="/app/practice-tests"><Button variant="secondary" size="sm">Take Practice Test</Button></Link>
              <Link to="/app/progress"><Button variant="secondary" size="sm">View Skill Progress</Button></Link>
              <Link to="/app/finance"><Button variant="secondary" size="sm">Invoices & Payments</Button></Link>
              <Link to="/app/support"><Button variant="secondary" size="sm">Raise Support Ticket</Button></Link>
            </div>
          </Card>
        </>
      )}

      <ConfirmDialog
        open={confirmDemo !== null}
        onClose={() => setConfirmDemo(null)}
        onConfirm={() => { if (confirmDemo) void handleDemoAction(confirmDemo); }}
        title={confirmDemo === 'load' ? 'Load Development Demo Data?' : 'Remove Demo Data?'}
        message={
          confirmDemo === 'load'
            ? 'This inserts clearly tagged [Demo] staff, instructors, learners, vehicles, bookings, and invoices strictly for testing workflows. You can remove them anytime.'
            : 'This removes only records created by the demo loader and preserves all real learner records, courses, settings, and transactions.'
        }
        confirmLabel={confirmDemo === 'load' ? 'Load Demo Records' : 'Remove Demo Records'}
        danger={confirmDemo === 'clear'}
      />
    </div>
  );
}
