import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../utils/errors';

export function RegisterPage() {
  const { register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    department: '',
    studentOrEmployeeId: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const user = await register(form);
      addToast({
        title: 'Account created',
        message: `Welcome to CampusPulse, ${user.name}!`,
        type: 'success',
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h2 className="text-xl font-semibold text-slate-100">Create student account</h2>
      <p className="mt-1 text-sm text-slate-400">
        Public registration creates a student account. Faculty & admin roles are assigned by campus administrators.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
        <div>
          <label htmlFor="name" className="block text-xs font-medium text-slate-300">
            Full Name
          </label>
          <input
            id="name"
            type="text"
            required
            minLength={2}
            value={form.name}
            onChange={handleChange('name')}
            placeholder="Aarav Sharma"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus-ring"
          />
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-xs font-medium text-slate-300">
            Campus Email
          </label>
          <input
            id="reg-email"
            type="email"
            required
            value={form.email}
            onChange={handleChange('email')}
            placeholder="aarav@campus.edu"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus-ring"
          />
        </div>

        <div>
          <label htmlFor="reg-password" className="block text-xs font-medium text-slate-300">
            Password (min 8 chars, letters + numbers)
          </label>
          <input
            id="reg-password"
            type="password"
            required
            minLength={8}
            value={form.password}
            onChange={handleChange('password')}
            placeholder="Password123"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus-ring"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="department" className="block text-xs font-medium text-slate-300">
              Department
            </label>
            <input
              id="department"
              type="text"
              value={form.department}
              onChange={handleChange('department')}
              placeholder="Computer Science"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus-ring"
            />
          </div>
          <div>
            <label htmlFor="studentId" className="block text-xs font-medium text-slate-300">
              Student ID
            </label>
            <input
              id="studentId"
              type="text"
              value={form.studentOrEmployeeId}
              onChange={handleChange('studentOrEmployeeId')}
              placeholder="CS2026001"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus-ring"
            />
          </div>
        </div>

        <Button type="submit" loading={submitting} className="w-full">
          Create Account
        </Button>
      </form>

      <p className="mt-5 text-center text-xs text-slate-400">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-cyan-400 hover:text-cyan-300">
          Sign in
        </Link>
      </p>
    </div>
  );
}
