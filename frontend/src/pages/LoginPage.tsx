import { useEffect, useState, type FormEvent } from 'react';
import { Lock } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../contexts/AuthContext';
import { extractApiError } from '../services/apiClient';
import { validateLoginForm, type FieldErrors } from '../utils/validation';

export function LoginPage() {
  const { api, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { from?: string; registered?: boolean } | null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSlowRequest, setIsSlowRequest] = useState(false);

  // Trigger a lightweight warm-up ping on cold-sleeping cloud hosts while user enters credentials.
  useEffect(() => {
    void api.health?.().catch(() => {});
  }, [api]);

  useEffect(() => {
    if (!isSubmitting) return;
    const timer = window.setTimeout(() => setIsSlowRequest(true), 4000);
    return () => window.clearTimeout(timer);
  }, [isSubmitting]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);
    const errors = validateLoginForm({ email, password });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    setIsSlowRequest(false);
    try {
      await login({ email: email.trim(), password });
      navigate(state?.from || '/', { replace: true });
    } catch (err) {
      setSubmitError(extractApiError(err).message);
    } finally {
      setIsSubmitting(false);
      setIsSlowRequest(false);
    }
  }

  return (
    <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="bg-[#101828] px-6 py-5 text-white">
        <div className="flex items-center gap-2 text-xs font-medium text-indigo-200">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          StagePass Account
        </div>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight">Sign in</h1>
        <p className="mt-1 text-sm text-slate-300">
          Access your bookings and reserve tickets for upcoming events.
        </p>
      </div>

      <div className="p-6">
        <div className="space-y-3">
          {state?.registered && (
            <Alert variant="success">Account created. Sign in with your new credentials.</Alert>
          )}
          {submitError && <Alert variant="error">{submitError}</Alert>}
        </div>

        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-[#1D2939]">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#1D2939] shadow-xs focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
            />
            {fieldErrors.email && <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>}
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-[#1D2939]">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#1D2939] shadow-xs focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
            />
            {fieldErrors.password && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.password}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-[#635BFF] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#5249E5] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </button>
          {isSlowRequest && (
            <p role="status" className="text-center text-xs text-[#667085]">
              Waking up the backend server — the first request after idle can take up to a minute.
            </p>
          )}
        </form>

        <p className="mt-5 text-center text-sm text-[#667085]">
          New here?{' '}
          <Link to="/register" className="font-semibold text-[#635BFF] hover:text-[#5249E5]">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
