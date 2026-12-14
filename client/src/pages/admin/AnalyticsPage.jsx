import { useEffect, useState } from 'react';
import { BarChart3, Boxes, Percent, TrendingUp, Wrench } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, StatCard } from '../../components/common/Card';
import { Skeleton } from '../../components/common/Skeleton';
import { analyticsService } from '../../services/analytics.service';

const PIE_COLORS = ['#10B981', '#F59E0B', '#06B6D4', '#8B5CF6', '#F43F5E', '#64748B'];

export function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const [granularity, setGranularity] = useState('daily');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    analyticsService
      .getOverview({ days, granularity })
      .then((res) => {
        if (mounted) setData(res);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [days, granularity]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  const statusData = Object.entries(data?.bookings?.byStatus || {}).map(([name, value]) => ({
    name: name.replace('_', ' '),
    value,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Campus Analytics</h1>
          <p className="mt-1 text-sm text-slate-400">
            Live MongoDB aggregation insights for utilization, trends, and maintenance.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            aria-label="Analytics time window"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>

          <select
            aria-label="Trend granularity"
            value={granularity}
            onChange={(e) => setGranularity(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Resources"
          value={data?.resources?.total || 0}
          subtitle={`${data?.resources?.available || 0} available`}
          icon={Boxes}
          accent="cyan"
        />
        <StatCard
          title="Total Bookings"
          value={data?.bookings?.total || 0}
          subtitle={`${data?.bookings?.active || 0} active`}
          icon={BarChart3}
          accent="violet"
        />
        <StatCard
          title="Cancellation Rate"
          value={`${data?.bookings?.cancellationRate ?? 0}%`}
          subtitle={`Rejection rate: ${data?.bookings?.rejectionRate ?? 0}%`}
          icon={Percent}
          accent="amber"
        />
        <StatCard
          title="Maintenance Requests"
          value={data?.maintenance?.total || 0}
          subtitle={`${data?.maintenance?.blockingCount || 0} currently blocking`}
          icon={Wrench}
          accent="rose"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-100">
            <TrendingUp className="h-4 w-4 text-cyan-400" />
            Booking Trends ({granularity})
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.trends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" />
                <XAxis dataKey="period" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111827',
                    borderColor: '#1F2937',
                    borderRadius: '8px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total"
                  stroke="#06B6D4"
                  fill="#06B6D4"
                  fillOpacity={0.2}
                />
                <Area
                  type="monotone"
                  dataKey="approved"
                  name="Approved"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.15}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-base font-semibold text-slate-100">
            Booking Status Distribution
          </h2>
          {statusData.length === 0 ? (
            <p className="py-24 text-center text-xs text-slate-400">No booking data yet.</p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={95}
                    paddingAngle={3}
                  >
                    {statusData.map((_, index) => (
                      <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111827',
                      borderColor: '#1F2937',
                      borderRadius: '8px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 text-base font-semibold text-slate-100">
            Resource Utilization (%)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.utilization || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" />
                <XAxis dataKey="code" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111827',
                    borderColor: '#1F2937',
                    borderRadius: '8px',
                  }}
                />
                <Bar dataKey="utilizationPercent" name="Utilization %" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-base font-semibold text-slate-100">Top Booked Resources</h2>
          {(!data?.topResources || data.topResources.length === 0) ? (
            <p className="py-12 text-center text-xs text-slate-400">No resource usage recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="py-2">Resource</th>
                    <th className="py-2 text-right">Bookings</th>
                    <th className="py-2 text-right">Booked Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {data.topResources.map((r) => (
                    <tr key={r.resourceId}>
                      <td className="py-2.5">
                        <p className="font-medium text-slate-100">{r.name}</p>
                        <p className="text-xs font-mono text-cyan-400">{r.code}</p>
                      </td>
                      <td className="py-2.5 text-right text-slate-200">{r.bookingCount}</td>
                      <td className="py-2.5 text-right text-slate-300">{r.totalHours}h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
