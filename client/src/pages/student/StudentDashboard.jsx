import { useEffect, useState } from 'react';
import { Bell, Boxes, CalendarCheck2, Clock, Plus, QrCode } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card, StatCard } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { Skeleton } from '../../components/common/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/SocketContext';
import { bookingsService } from '../../services/bookings.service';
import { resourcesService } from '../../services/resources.service';
import { formatDateTime, formatTimeRange } from '../../utils/formatters';

export function StudentDashboard() {
  const { user } = useAuth();
  const { notifications, unreadCount } = useNotifications();
  const [bookings, setBookings] = useState([]);
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [bkData, resData] = await Promise.all([
          bookingsService.list({ page: 1, limit: 20 }),
          resourcesService.list({ page: 1, limit: 4, operationalStatus: 'available' }),
        ]);
        if (!mounted) return;
        setBookings(bkData.bookings || []);
        setResources(resData.resources || []);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const now = new Date();
  const upcoming = bookings.filter(
    (b) => ['approved', 'checked_in'].includes(b.status) && new Date(b.endTime) > now
  );
  const pending = bookings.filter((b) => b.status === 'pending');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Welcome back, {user?.name}</h1>
          <p className="mt-1 text-sm text-slate-400">
            Track your reservations, explore campus resources, and check in with QR.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/qr-checkin">
            <Button variant="secondary">
              <QrCode className="h-4 w-4" />
              QR Check-In
            </Button>
          </Link>
          <Link to="/resources">
            <Button>
              <Plus className="h-4 w-4" />
              Book Resource
            </Button>
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Total Bookings"
            value={bookings.length}
            subtitle="All-time reservations"
            icon={CalendarCheck2}
            accent="cyan"
          />
          <StatCard
            title="Upcoming Approved"
            value={upcoming.length}
            subtitle="Ready for check-in"
            icon={Clock}
            accent="emerald"
          />
          <StatCard
            title="Pending Requests"
            value={pending.length}
            subtitle="Awaiting approval"
            icon={Boxes}
            accent="amber"
          />
          <StatCard
            title="Unread Alerts"
            value={unreadCount}
            subtitle="Real-time updates"
            icon={Bell}
            accent="violet"
          />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100">Upcoming & Recent Bookings</h2>
            <Link to="/bookings" className="text-xs font-medium text-cyan-400 hover:text-cyan-300">
              View all
            </Link>
          </div>
          {bookings.length === 0 ? (
            <EmptyState
              icon={CalendarCheck2}
              title="No bookings yet"
              description="Browse labs, classrooms, and equipment to make your first reservation."
              action={
                <Link to="/resources">
                  <Button size="sm">Explore Resources</Button>
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-slate-800/80">
              {bookings.slice(0, 5).map((booking) => (
                <div
                  key={booking._id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/bookings/${booking._id}`}
                      className="text-sm font-medium text-slate-100 hover:text-cyan-400"
                    >
                      {booking.resource?.name || 'Resource'}
                    </Link>
                    <p className="text-xs text-slate-400">
                      {formatTimeRange(booking.startTime, booking.endTime)}
                    </p>
                  </div>
                  <StatusBadge status={booking.status} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100">Recent Notifications</h2>
            <Link
              to="/notifications"
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              View all
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No notifications yet.</p>
          ) : (
            <div className="space-y-3">
              {notifications.slice(0, 4).map((n) => (
                <div
                  key={n._id}
                  className="rounded-lg border border-slate-800 bg-[#1B2433]/60 p-3"
                >
                  <p className="text-xs font-semibold text-slate-200">{n.title}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{n.message}</p>
                  <p className="mt-1 text-[10px] text-slate-500">{formatDateTime(n.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-100">Available Resources</h2>
          <Link to="/resources" className="text-xs font-medium text-cyan-400 hover:text-cyan-300">
            Browse catalog
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {resources.map((res) => (
            <Link
              key={res._id}
              to={`/resources/${res._id}`}
              className="rounded-xl border border-slate-800 bg-[#1B2433]/50 p-4 transition-colors hover:border-cyan-500/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-cyan-400">{res.code}</span>
                <StatusBadge status={res.operationalStatus} />
              </div>
              <p className="mt-2 truncate text-sm font-semibold text-slate-100">{res.name}</p>
              <p className="mt-1 text-xs text-slate-400">
                {res.location?.building} · Cap {res.capacity}
              </p>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
