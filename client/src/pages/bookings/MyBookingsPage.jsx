import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck2, Eye, QrCode, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { Pagination } from '../../components/common/Pagination';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../context/ToastContext';
import { bookingsService } from '../../services/bookings.service';
import { extractErrorMessage } from '../../utils/errors';
import { formatTimeRange } from '../../utils/formatters';

const STATUSES = ['', 'pending', 'approved', 'checked_in', 'completed', 'rejected', 'cancelled'];

export function MyBookingsPage() {
  const { addToast } = useToast();
  const [bookings, setBookings] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await bookingsService.list({ page, limit: 10, status });
      setBookings(data.bookings || []);
      setMeta(data.meta);
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleCancel = async (e) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await bookingsService.cancel(cancelTarget._id, cancelReason || 'Cancelled by user');
      addToast({ title: 'Booking cancelled', type: 'info' });
      setCancelTarget(null);
      setCancelReason('');
      await loadBookings();
    } catch (err) {
      addToast({ title: 'Cancellation failed', message: extractErrorMessage(err), type: 'error' });
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">My Bookings</h1>
          <p className="mt-1 text-sm text-slate-400">
            Track your reservation requests, QR passes, and booking history.
          </p>
        </div>
        <select
          aria-label="Filter bookings by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
        >
          <option value="">All Statuses</option>
          {STATUSES.filter(Boolean).map((s) => (
            <option key={s} value={s} className="capitalize">
              {s.replace('_', ' ')}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarCheck2}
          title="No bookings found"
          description="Reserve a campus resource to see your bookings here."
          action={
            <Link to="/resources">
              <Button size="sm">Explore Resources</Button>
            </Link>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-[#1B2433]/60 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Purpose</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {bookings.map((b) => (
                  <tr key={b._id} className="hover:bg-[#1B2433]/30">
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-100">{b.resource?.name}</p>
                      <p className="text-xs font-mono text-cyan-400">{b.resource?.code}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-300">
                      {formatTimeRange(b.startTime, b.endTime)}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3.5 text-xs text-slate-400">
                      {b.purpose}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link to={`/bookings/${b._id}`}>
                          <Button size="sm" variant="secondary">
                            {b.status === 'approved' ? (
                              <>
                                <QrCode className="h-3.5 w-3.5" />
                                QR & Details
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                Details
                              </>
                            )}
                          </Button>
                        </Link>
                        {['pending', 'approved'].includes(b.status) && (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => setCancelTarget(b)}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4">
            <Pagination meta={meta} onPageChange={setPage} />
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Booking"
      >
        <form onSubmit={handleCancel} className="space-y-4">
          <p className="text-xs text-slate-400">
            Are you sure you want to cancel your reservation for{' '}
            <strong className="text-slate-200">{cancelTarget?.resource?.name}</strong>?
          </p>
          <label htmlFor="booking-cancel-reason" className="sr-only">
            Cancellation reason (optional)
          </label>
          <input
            id="booking-cancel-reason"
            type="text"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Optional cancellation reason..."
            className="w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>
              Keep Booking
            </Button>
            <Button type="submit" variant="danger" loading={cancelling}>
              Confirm Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
