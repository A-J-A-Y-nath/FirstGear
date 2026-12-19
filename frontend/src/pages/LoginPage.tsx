import {useEffect, useState, type FormEvent} from 'react';
import {Link, Navigate, useLocation, useNavigate, useSearchParams} from 'react-router-dom';
import {AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, Mail, User} from 'lucide-react';
import {useAuth} from '../auth/useAuth';
import {BrandLogo, Button, Input, StatusIndicator} from '../components/ui';
import {getHomePathForRole} from '../config/roles';
import heroDrivingImg from '../assets/images/hero_driving.jpg';
import {
  INTENT_LABELS,
  isValidIntentKey,
  resolveIntentDestination,
  sanitizeInternalPath,
  type PublicIntentKey,
} from '../modules/public_site/routing';
import {authService} from '../services/authService';
import {healthService} from '../services/healthService';
import type {NormalizedApiError} from '../types/api';
import type {UserRole} from '../types/auth';

interface LoginLocationState {
  from?: string;
  intent?: string;
  intentLabel?: string;
}

interface LoginPageProps {
  initialMode?: 'login' | 'signup';
}

export function LoginPage({initialMode = 'login'}: LoginPageProps) {
  const {isAuthenticated, user, login, register, setupInitialAdmin, sessionNotice, clearSessionNotice} = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const locationState = (location.state as LoginLocationState | null) ?? null;
  const rawIntent = locationState?.intent ?? searchParams.get('intent');
  const preservedIntent: PublicIntentKey | null = isValidIntentKey(rawIntent) ? rawIntent : null;
  const preservedIntentLabel =
    preservedIntent ? INTENT_LABELS[preservedIntent].label : locationState?.intentLabel ?? null;
  const preservedFrom = sanitizeInternalPath(locationState?.from);

  const [mode, setMode] = useState<'login' | 'signup' | 'setup'>(initialMode);
  const [setupAllowed, setSetupAllowed] = useState(false);
  const [apiStatus, setApiStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [heroError, setHeroError] = useState(false);

  // Sync mode when switching directly between /login and /signup routes
  useEffect(() => {
    setMode((prev) => (prev === 'setup' ? prev : initialMode));
  }, [initialMode]);

  const resolvePostAuthPath = (role: UserRole): string => {
    if (preservedIntent) {
      return resolveIntentDestination(preservedIntent, role);
    }
    if (preservedFrom) {
      return preservedFrom;
    }
    return getHomePathForRole(role);
  };

  // Form states
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const probe = async () => {
      try {
        const api = await healthService.checkApi();
        if (!active) return;
        setApiStatus(api.status === 'ok' ? 'online' : 'offline');

        const setup = await authService.getSetupStatus();
        if (!active) return;
        setSetupAllowed(setup.setup_enabled);
        if (setup.setup_enabled && initialMode === 'login' && !preservedIntent) {
          setMode('setup');
        }
      } catch {
        if (active) setApiStatus('offline');
      }
    };
    void probe();
    return () => {
      active = false;
    };
  }, []);

  if (isAuthenticated && user) {
    return <Navigate to={resolvePostAuthPath(user.role)} replace />;
  }

  const handleLoginSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    clearSessionNotice();
    setIsSubmitting(true);

    try {
      const profile = await login({email: email.trim(), password});
      navigate(resolvePostAuthPath(profile.role), {replace: true});
    } catch (err) {
      const normalized = err as NormalizedApiError;
      setErrorMessage(normalized?.message || 'Sign-in failed. Please verify your credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignupSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    clearSessionNotice();

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const profile = await register({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
      });
      navigate(resolvePostAuthPath(profile.role), {replace: true});
    } catch (err) {
      const normalized = err as NormalizedApiError;
      setErrorMessage(normalized?.message || 'Unable to create account. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetupSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      await setupInitialAdmin({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
      });
      setSetupAllowed(false);
      setMode('login');
      setPassword('');
      setSuccessMessage(
        'Initial Admin/Owner account created. Sign in below with the email and password you just set.',
      );
    } catch (err) {
      const normalized = err as NormalizedApiError;
      setErrorMessage(normalized?.message || 'Unable to create initial Admin/Owner account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#FAF7FC]">
      {/* Left visual anchor panel — Deep Royal Mulberry with editorial photography */}
      <div className="relative hidden lg:flex lg:col-span-5 xl:col-span-6 flex-col justify-between overflow-hidden bg-[#48235C] p-10 text-white">
        {!heroError && (
          <img
            src={heroDrivingImg}
            alt="Modern driving school vehicle driving along a calm city avenue at twilight"
            onError={() => setHeroError(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#2A1438]/95 via-[#48235C]/75 to-[#48235C]/65"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <BrandLogo variant="light" />
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <h1 className="text-3xl font-bold tracking-tight leading-tight text-white">
            Driving school operations, organized from day one.
          </h1>
          <p className="text-sm leading-relaxed text-[#EDE2F5]">
            A modular workspace built for Owners, Office Staff, Instructors, and Learners &amp;
            Parents sharing a single unified account.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-4 text-xs text-[#E8DDF0]">
          <span>Admin / Owner</span>
          <span aria-hidden="true">·</span>
          <span>Office Staff</span>
          <span aria-hidden="true">·</span>
          <span>Instructor</span>
          <span aria-hidden="true">·</span>
          <span>Learner / Parent</span>
        </div>
      </div>

      {/* Right form column */}
      <div className="firstgear-doodle-bg flex flex-col justify-center lg:col-span-7 xl:col-span-6 px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-4 flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E3481] hover:text-[#48235C] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to FirstGear website
            </Link>
          </div>

          <div className="mb-6 lg:hidden">
            <BrandLogo variant="dark" />
          </div>

          <div className="rounded-2xl border border-[#DFCEE9] bg-white/95 backdrop-blur-[2px] p-8 sm:p-10 shadow-[0_14px_40px_-18px_rgba(72,35,92,0.22),0_2px_8px_-2px_rgba(72,35,92,0.06)]">
            {preservedIntentLabel && (
              <div
                className="mb-5 rounded-lg border border-[#E8DDF0] bg-[#F6ECFA] px-3.5 py-2.5 text-xs text-[#48235C]"
                role="status"
              >
                Continue to <strong className="font-semibold">{preservedIntentLabel}</strong> after
                signing in or creating your account.
              </div>
            )}
            <div className="mb-7 text-center">
              <h2 className="text-[26px] font-bold tracking-tight text-[#48235C] leading-tight">
                {mode === 'setup'
                  ? 'Initialize Admin account'
                  : mode === 'signup'
                    ? 'Create account'
                    : 'Sign in'}
              </h2>
              <div
                className="mx-auto mt-3 h-1 w-10 rounded-full bg-gradient-to-r from-[#6E3481] to-[#A569BD]"
                aria-hidden="true"
              />
            </div>

            {sessionNotice && (
              <div
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-[#E8DDF0] bg-[#F6ECFA] px-3.5 py-3 text-xs text-[#48235C]"
                role="status"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#6E3481]" />
                <span>{sessionNotice}</span>
              </div>
            )}

            {successMessage && (
              <div
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-3 text-xs text-[#166534]"
                role="status"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-3 text-xs text-[#991B1B]"
                role="alert"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {mode === 'setup' ? (
              <form onSubmit={handleSetupSubmit} className="space-y-4">
                <Input
                  label="Full name"
                  type="text"
                  name="full_name"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Morgan"
                  leftAdornment={<User className="h-4 w-4" />}
                />
                <Input
                  label="Admin email address"
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@yourdrivingschool.com"
                  leftAdornment={<Mail className="h-4 w-4" />}
                />
                <Input
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  helperText="Hashed securely on the server. Once created, you can add Office Staff, Instructor, and Learner/Parent accounts."
                  leftAdornment={<Lock className="h-4 w-4" />}
                  rightAdornment={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="p-1 text-[#7E668F] hover:text-[#48235C] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                />

                <Button type="submit" size="lg" className="w-full" isLoading={isSubmitting}>
                  Create Admin / Owner account
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMessage(null);
                  }}
                  className="w-full text-center text-xs font-medium text-[#6E3481] hover:text-[#48235C] cursor-pointer pt-1"
                >
                  Already have an account? Sign in instead
                </button>
              </form>
            ) : mode === 'signup' ? (
              <form onSubmit={handleSignupSubmit} className="space-y-4">
                <Input
                  label="Full name"
                  type="text"
                  name="full_name"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Rohan Kulkarni"
                  leftAdornment={<User className="h-4 w-4" />}
                />
                <Input
                  label="Email address"
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  leftAdornment={<Mail className="h-4 w-4" />}
                />
                <Input
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  leftAdornment={<Lock className="h-4 w-4" />}
                  rightAdornment={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="p-1 text-[#7E668F] hover:text-[#48235C] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                />
                <Input
                  label="Confirm password"
                  type={showPassword ? 'text' : 'password'}
                  name="confirm_password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  helperText="Creates a unified Learner/Parent account. Staff and Instructor accounts are provisioned by an Admin/Owner."
                  leftAdornment={<Lock className="h-4 w-4" />}
                />

                <Button type="submit" size="lg" className="w-full" isLoading={isSubmitting}>
                  Create Learner / Parent account
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setConfirmPassword('');
                    setMode('login');
                    navigate(
                      preservedIntent ? `/login?intent=${encodeURIComponent(preservedIntent)}` : '/login',
                      {state: locationState, replace: true},
                    );
                  }}
                  className="w-full text-center text-xs font-medium text-[#6E3481] hover:text-[#48235C] cursor-pointer pt-1"
                >
                  Already have an account? Sign in
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <Input
                  label="Email address"
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@drivingschool.com"
                  leftAdornment={<Mail className="h-4 w-4" />}
                />
                <Input
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  leftAdornment={<Lock className="h-4 w-4" />}
                  rightAdornment={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="p-1 text-[#7E668F] hover:text-[#48235C] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                />

                <Button type="submit" size="lg" className="w-full" isLoading={isSubmitting}>
                  Sign in
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setSuccessMessage(null);
                    setPassword('');
                    setConfirmPassword('');
                    setMode('signup');
                    navigate(
                      preservedIntent ? `/signup?intent=${encodeURIComponent(preservedIntent)}` : '/signup',
                      {state: locationState, replace: true},
                    );
                  }}
                  className="w-full text-center text-xs font-medium text-[#6E3481] hover:text-[#48235C] cursor-pointer pt-1"
                >
                  New learner or parent? Create an account
                </button>

                {setupAllowed && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('setup');
                      setErrorMessage(null);
                    }}
                    className="w-full text-center text-xs font-medium text-[#7E668F] hover:text-[#48235C] cursor-pointer"
                  >
                    First time here? Initialize Admin / Owner account
                  </button>
                )}
              </form>
            )}

            <div className="mt-6 flex items-center justify-between border-t border-[#EFE7F5] pt-4">
              <span className="text-xs text-[#7E668F]">API connection</span>
              {apiStatus === 'checking' && <StatusIndicator label="Checking..." tone="neutral" />}
              {apiStatus === 'online' && <StatusIndicator label="API reachable" tone="success" />}
              {apiStatus === 'offline' && <StatusIndicator label="API unreachable" tone="error" />}
            </div>
          </div>

          <p className="mt-5 text-center text-xs text-[#7E668F]">
            Learner and Parent share one single account and dashboard.
          </p>
        </div>
      </div>
    </div>
  );
}
