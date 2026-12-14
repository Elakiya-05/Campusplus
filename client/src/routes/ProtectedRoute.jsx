import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getDashboardPath } from '../utils/permissions';

export function ProtectedRoute() {
  const { isAuthenticated, loading, sessionError, retrySession } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090D16] text-slate-300">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
          <p className="text-sm text-slate-400">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated && sessionError) {
    // The session could not be checked (e.g. rate limited), which is not the same as
    // being logged out, so offer a retry instead of bouncing to the login page.
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090D16] px-4 text-slate-300">
        <div
          role="alert"
          className="w-full max-w-sm rounded-xl border border-amber-500/30 bg-[#111827] p-6 text-center"
        >
          <h1 className="text-base font-semibold text-slate-100">Couldn&apos;t restore your session</h1>
          <p className="mt-2 text-sm text-slate-400">{sessionError}</p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={retrySession}
              className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-cyan-400 focus-ring"
            >
              Try again
            </button>
            <Link
              to="/login"
              state={{ from: location }}
              className="text-xs text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
            >
              Go to sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

export function RoleRoute({ allowedRoles }) {
  const { user } = useAuth();

  if (!user || !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPath(user?.role)} replace />;
  }

  return <Outlet />;
}

export function ApproverRoute() {
  const { user } = useAuth();
  const allowed =
    user?.role === 'admin' || (user?.role === 'faculty' && user?.canApproveBookings === true);

  if (!allowed) {
    return <Navigate to={getDashboardPath(user?.role)} replace />;
  }

  return <Outlet />;
}
