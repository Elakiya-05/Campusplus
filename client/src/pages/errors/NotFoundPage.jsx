import { Link } from 'react-router-dom';
import { Button } from '../../components/common/Button';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center text-center">
      <p className="text-5xl font-bold text-cyan-400">404</p>
      <h1 className="mt-3 text-xl font-semibold text-slate-100">Page not found</h1>
      <p className="mt-1 text-sm text-slate-400">
        The campus resource or page you requested does not exist.
      </p>
      <Link to="/" className="mt-6">
        <Button>Back to Dashboard</Button>
      </Link>
    </div>
  );
}
