import { useCallback, useEffect, useState } from 'react';
import { Check, CheckSquare, ShieldAlert, Wrench, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card, StatCard } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { bookingsService } from '../../services/bookings.service';
import { maintenanceService } from '../../services/maintenance.service';
import { extractErrorMessage } from '../../utils/errors';
import { formatTimeRange } from '../../utils/formatters';
import { canApproveBookings } from '../../utils/permissions';

export function FacultyDashboard() {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const { addToast } = useToast();
  const hasApprovalPriv = canApproveBookings(user);

  const [pendingBookings, setPendingBookings] = useState([]);
  const [maintenance, setMaintenance] = useState([]);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const loadData = useCallback(async () => {
    const requests = [maintenanceService.list({ page: 1, limit: 10 })];
    if (hasApprovalPriv) {
      requests.push(bookingsService.list({ status: 'pending', page: 1, limit: 10 }));
    }
    const [mntRes, bkRes] = await Promise.all(requests);
    setMaintenance(mntRes.maintenanceRequests || []);
    if (bkRes) {
      setPendingBookings(bkRes.bookings || []);
    }
  }, [hasApprovalPriv]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApprove = async (bookingId) => {
    setActionLoading(true);
    try {
      await bookingsService.approve(bookingId);
      addToast({ title: 'Booking approved', type: 'success' });
      await loadData();
    } catch (err) {
      addToast({ title: 'Approval failed', message: extractErrorMessage(err), type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setActionLoading(true);
    try {
      await bookingsService.reject(rejectTarget._id, rejectReason);
      addToast({ title: 'Booking rejected', type: 'info' });
      setRejectTarget(null);
      setRejectReason('');
      await loadData();
    } catch (err) {
      addToast({ title: 'Rejection failed', message: extractErrorMessage(err), type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const assignedToMe = maintenance.filter(
    (m) => m.assignedTo?._id === user?._id || m.reportedBy?._id === user?._id
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Faculty Workspace</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage reservations, review delegated approvals, and report campus maintenance.
          </p>
        </div>
        <div className="flex gap-3">
          <Link to="/resources">
            <Button variant="secondary">Explore Resources</Button>
          </Link>
          <Link to="/maintenance">
            <Button>Report Maintenance</Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Pending Approvals"
          value={hasApprovalPriv ? pendingBookings.length : 'Not Delegated'}
          subtitle={hasApprovalPriv ? 'Awaiting your decision' : 'Admin delegation required'}
          icon={CheckSquare}
          accent={hasApprovalPriv ? 'amber' : 'slate'}
        />
        <StatCard
          title="Related Maintenance"
          value={assignedToMe.length}
          subtitle="Reported or assigned to you"
          icon={Wrench}
          accent="violet"
        />
        <StatCard
          title="Unread Alerts"
          value={unreadCount}
          subtitle="Notifications"
          icon={ShieldAlert}
          accent="cyan"
        />
      </div>

      {hasApprovalPriv ? (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100">Pending Booking Approvals</h2>
            <Link to="/approvals" className="text-xs font-medium text-cyan-400 hover:text-cyan-300">
              Open approval queue
            </Link>
          </div>
          {pendingBookings.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="All caught up"
              description="There are no pending booking requests awaiting approval."
            />
          ) : (
            <div className="divide-y divide-slate-800">
              {pendingBookings.map((b) => (
                <div key={b._id} className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                  <div>
                    <p className="text-sm font-semibold text-slate-100">
                      {b.resource?.name} ·{' '}
                      <span className="text-xs font-normal text-slate-400">
                        by {b.user?.name}
                      </span>
                    </p>
                    <p className="text-xs text-slate-400">
                      {formatTimeRange(b.startTime, b.endTime)} — {b.purpose}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      disabled={actionLoading}
                      onClick={() => handleApprove(b._id)}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={actionLoading}
                      onClick={() => setRejectTarget(b)}
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : (
        <Card className="border-amber-500/30 bg-amber-500/5 p-5">
          <p className="text-sm font-semibold text-amber-300">
            Booking Approval Privileges Not Assigned
          </p>
          <p className="mt-1 text-xs text-slate-300">
            Your faculty account currently has standard reservation and maintenance reporting access.
            An administrator can grant booking approval permissions in User Management.
          </p>
        </Card>
      )}

      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-100">Maintenance Requests</h2>
          <Link to="/maintenance" className="text-xs font-medium text-cyan-400 hover:text-cyan-300">
            View all
          </Link>
        </div>
        {assignedToMe.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No maintenance requests reported or assigned to you.
          </p>
        ) : (
          <div className="divide-y divide-slate-800">
            {assignedToMe.slice(0, 5).map((m) => (
              <div key={m._id} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-100">{m.title}</p>
                  <p className="text-xs text-slate-400">{m.resource?.name}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={m.priority} />
                  <StatusBadge status={m.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Booking Request"
      >
        <form onSubmit={handleReject} className="space-y-4">
          <p className="text-xs text-slate-400">
            Provide a clear reason for rejecting{' '}
            <strong className="text-slate-200">{rejectTarget?.resource?.name}</strong>.
          </p>
          <label htmlFor="faculty-reject-reason" className="sr-only">
            Rejection reason
          </label>
          <textarea
            id="faculty-reject-reason"
            required
            minLength={3}
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason for rejection..."
            className="w-full rounded-lg border border-slate-700 bg-[#1B2433] p-3 text-sm text-slate-100 focus-ring"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={actionLoading}>
              Confirm Rejection
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
