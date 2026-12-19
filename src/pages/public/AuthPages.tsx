import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { Button, ErrorBanner, Input, Select, useToast } from '../../components/ui/Primitives';

function calcAgeClient(dob: string): number | null {
  if (!dob) return null;
  const b = new Date(dob);
  if (Number.isNaN(b.getTime())) return null;
  const t = new Date();
  let age = t.getFullYear() - b.getFullYear();
  const m = t.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && t.getDate() < b.getDate())) age -= 1;
  return age >= 0 && age < 120 ? age : null;
}

export function LoginPage() {
  const { bootstrap, login, setupOwner, pendingIntent } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const showFirstRunOwner = Boolean(bootstrap?.setupRequired);

  const redirectAfterAuth = (role: string) => {
    if (pendingIntent && (role === 'LEARNER' || role === 'OWNER' || role === 'STAFF')) {
      navigate(pendingIntent.type === 'course' ? `/app/courses?selected=${encodeURIComponent(pendingIntent.id)}` : '/app/courses');
      return;
    }
    navigate('/app/dashboard');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      toast(`Welcome back, ${user.fullName}.`, 'success');
      redirectAfterAuth(user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPass) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await setupOwner({
        fullName: ownerName,
        email,
        phone: ownerPhone,
        password,
      });
      toast('Owner account initialized securely.', 'success');
      redirectAfterAuth(user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create Owner account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-6 py-14">
      {pendingIntent && (
        <div className="mb-6 p-4 rounded-xl bg-blue-50 border border-blue-200 text-sm text-blue-900">
          Selected {pendingIntent.type}: <strong>{pendingIntent.label}</strong>. Sign in or register to continue directly to this selection.
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        {showFirstRunOwner ? (
          <form onSubmit={handleSetupOwner} className="space-y-4">
            <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
              <ShieldCheck className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
              <div>
                <h1 className="text-xl font-semibold text-slate-900">First-Run Owner Setup</h1>
                <p className="text-xs text-slate-600 mt-1">
                  No Owner account exists yet. Create the initial Owner / Super Admin credentials below. This setup locks permanently once submitted.
                </p>
              </div>
            </div>
            {error && <ErrorBanner message={error} />}
            <Input label="Owner Full Name" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
            <Input label="Email Address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Phone Number" value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} />
            <Input label="Password (min 8 characters)" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <Input label="Confirm Password" type="password" required value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} />
            <Button type="submit" disabled={submitting} className="w-full" size="lg">
              {submitting ? 'Initializing...' : 'Initialize Owner Account'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">Sign In</h1>
              <p className="text-sm text-slate-600 mt-1">Access your FirstGear Owner, Staff, Instructor, or Learner portal.</p>
            </div>
            {error && <ErrorBanner message={error} />}
            <Input label="Email Address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <Input label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            <Button type="submit" disabled={submitting} className="w-full" size="lg">
              {submitting ? 'Signing in...' : 'Sign In'}
            </Button>
            <div className="pt-4 border-t border-slate-100 text-center text-sm text-slate-600">
              New learner or parent?{' '}
              <Link to="/signup" className="text-blue-700 font-medium hover:underline">
                Create a learner account
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function SignupPage() {
  const { registerLearner, pendingIntent } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    dob: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    parentGuardianName: '',
    parentGuardianPhone: '',
    parentGuardianRelation: '',
    preferredVehicle: 'CAR',
    llNumber: '',
    llIssueDate: '',
    llExpiryDate: '',
    preferredTiming: '',
    pickupLocation: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const ageWarning = useMemo(() => {
    const age = calcAgeClient(form.dob);
    if (age === null) return null;
    if (form.preferredVehicle === 'TWO_WHEELER' && age < 16) {
      return `Calculated age is ${age} yrs. Minimum configured age for gearless two-wheelers is 16 yrs.`;
    }
    if (form.preferredVehicle === 'TWO_WHEELER' && age < 18) {
      return `Calculated age is ${age} yrs. Eligible for gearless scooters with guardian details; geared vehicles require 18+.`;
    }
    if (form.preferredVehicle !== 'TWO_WHEELER' && age < 18) {
      return `Calculated age is ${age} yrs. Minimum age for car training and licence is 18 yrs.`;
    }
    return null;
  }, [form.dob, form.preferredVehicle]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await registerLearner(form);
      toast('Registration submitted. Awaiting Office Staff verification.', 'success');
      if (pendingIntent) {
        navigate(`/app/courses?selected=${encodeURIComponent(pendingIntent.id)}`);
      } else {
        navigate('/app/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      {pendingIntent && (
        <div className="mb-6 p-4 rounded-xl bg-blue-50 border border-blue-200 text-sm text-blue-900">
          After registering, you will be redirected to <strong>{pendingIntent.label}</strong>. Course admission remains separate from account registration.
        </div>
      )}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="pb-5 border-b border-slate-100">
          <h1 className="text-2xl font-semibold text-slate-900">Learner / Parent Registration</h1>
          <p className="text-sm text-slate-600 mt-1">
            Public registration creates your account in Pending status. Office Staff verify documents and eligibility before course admission.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 mt-6">
          {error && <ErrorBanner message={error} />}
          {ageWarning && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{ageWarning}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Full Name" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            <Input label="Email Address" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input label="Phone Number" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input label="Password (min 8 characters)" type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <Input label="Date of Birth" type="date" required value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
            <Select label="Preferred Vehicle Category" value={form.preferredVehicle} onChange={(e) => setForm({ ...form, preferredVehicle: e.target.value })}>
              <option value="CAR">Car</option>
              <option value="TWO_WHEELER">Two-Wheeler</option>
              <option value="BOTH">Both</option>
            </Select>
          </div>
          <Input label="Residential Address" required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
            <Input label="Emergency Contact Name" required value={form.emergencyContactName} onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })} />
            <Input label="Emergency Contact Phone" required value={form.emergencyContactPhone} onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })} />
            <Input label="Parent / Guardian Name (if applicable)" value={form.parentGuardianName} onChange={(e) => setForm({ ...form, parentGuardianName: e.target.value })} />
            <Input label="Parent / Guardian Phone" value={form.parentGuardianPhone} onChange={(e) => setForm({ ...form, parentGuardianPhone: e.target.value })} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
            <Input label="LL Number (if available)" value={form.llNumber} onChange={(e) => setForm({ ...form, llNumber: e.target.value })} />
            <Input label="LL Issue Date" type="date" value={form.llIssueDate} onChange={(e) => setForm({ ...form, llIssueDate: e.target.value })} />
            <Input label="LL Expiry Date" type="date" value={form.llExpiryDate} onChange={(e) => setForm({ ...form, llExpiryDate: e.target.value })} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100">
            <p className="text-sm text-slate-600">
              Already registered?{' '}
              <Link to="/login" className="text-blue-700 font-medium hover:underline">Sign In</Link>
            </p>
            <Button type="submit" disabled={submitting} size="lg">
              {submitting ? 'Submitting...' : 'Submit Registration'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
