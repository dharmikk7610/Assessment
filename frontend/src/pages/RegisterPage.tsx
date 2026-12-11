import { useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../contexts/AuthContext';
import { extractApiError } from '../services/apiClient';
import { validateRegistrationForm, type FieldErrors } from '../utils/validation';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);
    const errors = validateRegistrationForm({ name, email, password });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await register({ name: name.trim(), email: email.trim(), password });
      navigate('/login', { replace: true, state: { registered: true } });
    } catch (err) {
      const apiErr = extractApiError(err);
      setSubmitError(apiErr.message);
      if (apiErr.details?.length) {
        const mapped: FieldErrors = {};
        for (const issue of apiErr.details) {
          mapped[issue.field] = issue.message;
        }
        setFieldErrors((prev) => ({ ...prev, ...mapped }));
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="bg-[#101828] px-6 py-5 text-white">
        <div className="flex items-center gap-2 text-xs font-medium text-indigo-200">
          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
          Join StagePass
        </div>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight">Create account</h1>
        <p className="mt-1 text-sm text-slate-300">
          Sign up to browse events and manage your bookings.
        </p>
      </div>

      <div className="p-6">
        {submitError && (
          <div className="mb-4">
            <Alert variant="error">{submitError}</Alert>
          </div>
        )}

        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="register-name" className="block text-sm font-medium text-[#1D2939]">
              Full name
            </label>
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={Boolean(fieldErrors.name)}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#1D2939] shadow-xs focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
            />
            {fieldErrors.name && <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>}
          </div>

          <div>
            <label htmlFor="register-email" className="block text-sm font-medium text-[#1D2939]">
              Email
            </label>
            <input
              id="register-email"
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
            <label htmlFor="register-password" className="block text-sm font-medium text-[#1D2939]">
              Password
            </label>
            <input
              id="register-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#1D2939] shadow-xs focus:border-[#635BFF] focus:ring-2 focus:ring-[#635BFF]/20 focus:outline-none"
            />
            <p className="mt-1 text-xs text-[#667085]">
              Minimum 8 characters with at least one letter and one digit.
            </p>
            {fieldErrors.password && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.password}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-[#635BFF] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#5249E5] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-[#667085]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#635BFF] hover:text-[#5249E5]">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
