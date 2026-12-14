import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../utils/errors';
import { getDashboardPath } from '../../utils/permissions';

export function LoginPage() {
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const user = await login({ email, password });
      addToast({ title: 'Welcome back', message: `Signed in as ${user.name}`, type: 'success' });
      const redirectTo = location.state?.from?.pathname || getDashboardPath(user.role);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h2 className="text-xl font-semibold text-slate-100">Sign in to your account</h2>
      <p className="mt-1 text-sm text-slate-400">
        Access campus labs, halls, equipment, and reservations.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="block text-xs font-medium text-slate-300">
            Campus Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@campus.edu"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus-ring"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-xs font-medium text-slate-300">
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus-ring"
          />
        </div>

        <Button type="submit" loading={submitting} className="w-full">
          Sign In
        </Button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-400">
        New student?{' '}
        <Link to="/register" className="font-medium text-cyan-400 hover:text-cyan-300">
          Create a student account
        </Link>
      </p>
    </div>
  );
}
