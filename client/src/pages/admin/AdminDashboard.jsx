import { useEffect, useState } from 'react';
import { Boxes, CalendarCheck2, CheckCircle2, Clock, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '../../components/common/Button';
import { Card, StatCard } from '../../components/common/Card';
import { Skeleton } from '../../components/common/Skeleton';
import { analyticsService } from '../../services/analytics.service';

export function AdminDashboard() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    analyticsService
      .getOverview({ days: 30, granularity: 'daily' })
      .then((data) => {
        if (mounted) setOverview(data);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const activeMaintenance =
    (overview?.maintenance?.open || 0) +
    (overview?.maintenance?.assigned || 0) +
    (overview?.maintenance?.inProgress || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Admin Operations Center</h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time campus resource intelligence, approvals, and maintenance health.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/resources">
            <Button variant="secondary">Manage Resources</Button>
          </Link>
          <Link to="/approvals">
            <Button>Review Approvals</Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Total Resources"
          value={overview?.resources?.total || 0}
          subtitle={`${overview?.resources?.available || 0} available · ${
            overview?.resources?.maintenance || 0
          } in maintenance`}
          icon={Boxes}
          accent="cyan"
        />
        <StatCard
          title="Available Resources"
          value={overview?.resources?.available || 0}
          subtitle="Ready for reservations"
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Under Maintenance"
          value={overview?.resources?.maintenance || 0}
          subtitle={`${overview?.maintenance?.blockingCount || 0} blocking reports`}
          icon={Wrench}
          accent="amber"
        />
        <StatCard
          title="Total Bookings"
          value={overview?.bookings?.total || 0}
          subtitle={`${overview?.bookings?.active || 0} active`}
          icon={CalendarCheck2}
          accent="violet"
        />
        <StatCard
          title="Pending Approvals"
          value={overview?.bookings?.pendingApprovals || 0}
          subtitle="Awaiting review"
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="Active Maintenance"
          value={activeMaintenance}
          subtitle={`${overview?.maintenance?.resolved || 0} resolved`}
          icon={Wrench}
          accent="rose"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100">Booking Trends (30d)</h2>
            <Link to="/analytics" className="text-xs font-medium text-cyan-400 hover:text-cyan-300">
              Full analytics
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview?.trends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" />
                <XAxis dataKey="period" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111827',
                    borderColor: '#1F2937',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  stroke="#06B6D4"
                  fill="#06B6D4"
                  fillOpacity={0.18}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-base font-semibold text-slate-100">
            Resource Utilization (%)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview?.utilization?.slice(0, 6) || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" />
                <XAxis dataKey="code" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111827',
                    borderColor: '#1F2937',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="utilizationPercent" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
