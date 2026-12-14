import { useCallback, useEffect, useState } from 'react';
import { Check, CheckSquare, X } from 'lucide-react';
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

export function BookingApprovalsPage() {
  const { addToast } = useToast();
  const [bookings, setBookings] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await bookingsService.list({ page, limit: 12, status });
      setBookings(data.bookings || []);
      setMeta(data.meta);
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleApprove = async (id) => {
    setProcessing(true);
    try {
      await bookingsService.approve(id);
      addToast({ title: 'Booking approved', type: 'success' });
      await loadBookings();
    } catch (err) {
      addToast({ title: 'Approval failed', message: extractErrorMessage(err), type: 'error' });
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setProcessing(true);
    try {
      await bookingsService.reject(rejectTarget._id, rejectReason);
      addToast({ title: 'Booking rejected', type: 'info' });
      setRejectTarget(null);
      setRejectReason('');
      await loadBookings();
    } catch (err) {
      addToast({ title: 'Rejection failed', message: extractErrorMessage(err), type: 'error' });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Booking Management</h1>
          <p className="mt-1 text-sm text-slate-400">
            Review, approve, or reject campus resource reservation requests.
          </p>
        </div>
        <select
          aria-label="Filter booking requests by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
        >
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="cancelled">Cancelled</option>
          <option value="">All Bookings</option>
        </select>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No bookings in this queue"
          description="Switch the status filter to view other booking records."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-[#1B2433]/60 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Requester</th>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Time Window</th>
                  <th className="px-4 py-3">Purpose</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {bookings.map((b) => (
                  <tr key={b._id} className="hover:bg-[#1B2433]/30">
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-100">{b.user?.name}</p>
                      <p className="text-xs text-slate-400">{b.user?.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-200">{b.resource?.name}</p>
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
                      {b.status === 'pending' && (
                        <div className="inline-flex items-center gap-2">
                          <Button
                            size="sm"
                            disabled={processing}
                            onClick={() => handleApprove(b._id)}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={processing}
                            onClick={() => setRejectTarget(b)}
                          >
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      )}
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
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Booking"
      >
        <form onSubmit={handleReject} className="space-y-4">
          <label htmlFor="approvals-reject-reason" className="sr-only">
            Rejection reason
          </label>
          <textarea
            id="approvals-reject-reason"
            required
            minLength={3}
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Enter rejection reason..."
            className="w-full rounded-lg border border-slate-700 bg-[#1B2433] p-3 text-sm text-slate-100 focus-ring"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={processing}>
              Reject Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
