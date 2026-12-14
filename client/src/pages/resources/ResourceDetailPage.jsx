import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Calendar, Clock, MapPin, ShieldCheck, Users } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, StatusBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../context/ToastContext';
import { bookingsService } from '../../services/bookings.service';
import { resourcesService } from '../../services/resources.service';
import { extractErrorMessage } from '../../utils/errors';
import { formatCategory, formatTimeRange, toLocalInputValue } from '../../utils/formatters';

export function ResourceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [resource, setResource] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState(() => new Date().toISOString().slice(0, 10));
  const [availability, setAvailability] = useState(null);

  const defaultStart = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const defaultEnd = new Date(defaultStart.getTime() + 60 * 60 * 1000);
  const [startInput, setStartInput] = useState(() => toLocalInputValue(defaultStart));
  const [endInput, setEndInput] = useState(() => toLocalInputValue(defaultEnd));
  const [purpose, setPurpose] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState('');

  const loadAvailability = useCallback(async () => {
    try {
      const data = await resourcesService.getAvailability(id, { date: dateFilter });
      setAvailability(data);
    } catch {
      // ignore
    }
  }, [id, dateFilter]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    resourcesService
      .getById(id)
      .then((res) => {
        if (mounted) setResource(res);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id]);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  const handleBook = async (e) => {
    e.preventDefault();
    setBookingError('');
    setSubmitting(true);

    try {
      const booking = await bookingsService.create({
        resourceId: id,
        purpose,
        startTime: new Date(startInput).toISOString(),
        endTime: new Date(endInput).toISOString(),
      });

      addToast({
        title: booking.status === 'approved' ? 'Booking Confirmed' : 'Booking Requested',
        message:
          booking.status === 'approved'
            ? 'Your reservation is auto-approved.'
            : 'Your request is pending approval.',
        type: 'success',
      });
      navigate(`/bookings/${booking._id}`);
    } catch (err) {
      setBookingError(extractErrorMessage(err, 'Unable to create booking'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!resource) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-slate-300">Resource not found.</p>
        <Link to="/resources" className="mt-4 inline-block text-xs text-cyan-400">
          Back to Explorer
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/resources"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-cyan-400"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Resource Explorer
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="font-mono text-xs font-semibold text-cyan-400">
                  {resource.code}
                </span>
                <h1 className="mt-1 text-2xl font-bold text-slate-100">{resource.name}</h1>
              </div>
              <StatusBadge status={resource.operationalStatus} />
            </div>

            <p className="mt-3 text-sm text-slate-300">
              {resource.description || 'No description provided.'}
            </p>

            <div className="mt-5 grid gap-3 rounded-xl border border-slate-800 bg-[#1B2433]/60 p-4 sm:grid-cols-3">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <MapPin className="h-4 w-4 text-cyan-400" />
                <span>
                  {resource.location?.building}
                  {resource.location?.floor ? `, ${resource.location.floor}` : ''}
                  {resource.location?.roomNumber ? ` (${resource.location.roomNumber})` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Users className="h-4 w-4 text-violet-400" />
                <span>Capacity: {resource.capacity}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>
                  {resource.requiresApproval ? 'Approval Required' : 'Instant Auto-Approval'}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Badge variant="violet">{formatCategory(resource.category)}</Badge>
              {resource.features?.map((f) => (
                <Badge key={f} variant="slate">
                  {f}
                </Badge>
              ))}
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                <Calendar className="h-4 w-4 text-cyan-400" />
                Occupied Slots
              </h2>
              <input
                type="date"
                aria-label="Check availability date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-1.5 text-xs text-slate-100 focus-ring"
              />
            </div>

            {!availability || availability.occupiedSlots.length === 0 ? (
              <p className="rounded-lg border border-slate-800 bg-[#1B2433]/40 p-4 text-xs text-emerald-300">
                No occupied reservations on {dateFilter}.
              </p>
            ) : (
              <div className="space-y-2">
                {availability.occupiedSlots.map((slot) => (
                  <div
                    key={slot.bookingId}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#1B2433]/60 px-3.5 py-2.5 text-xs"
                  >
                    <span className="inline-flex items-center gap-2 text-slate-200">
                      <Clock className="h-3.5 w-3.5 text-amber-400" />
                      {formatTimeRange(slot.startTime, slot.endTime)}
                    </span>
                    <StatusBadge status={slot.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card className="h-fit p-6">
          <h2 className="text-base font-semibold text-slate-100">Reserve Resource</h2>
          <p className="mt-1 text-xs text-slate-400">
            Select your start/end window. Conflicts are checked atomically on the server.
          </p>

          {resource.operationalStatus !== 'available' && (
            <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300">
              This resource is currently <strong>{resource.operationalStatus}</strong> and cannot
              accept new reservations.
            </div>
          )}

          {bookingError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300"
            >
              {bookingError}
            </div>
          )}

          <form onSubmit={handleBook} className="mt-4 space-y-4">
            <div>
              <label htmlFor="start-time" className="block text-xs font-medium text-slate-300">
                Start Time
              </label>
              <input
                id="start-time"
                type="datetime-local"
                required
                value={startInput}
                onChange={(e) => setStartInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
              />
            </div>

            <div>
              <label htmlFor="end-time" className="block text-xs font-medium text-slate-300">
                End Time
              </label>
              <input
                id="end-time"
                type="datetime-local"
                required
                value={endInput}
                onChange={(e) => setEndInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
              />
            </div>

            <div>
              <label htmlFor="purpose" className="block text-xs font-medium text-slate-300">
                Purpose
              </label>
              <textarea
                id="purpose"
                required
                minLength={3}
                rows={3}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g., Robotics lab project testing"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] p-3 text-sm text-slate-100 placeholder-slate-500 focus-ring"
              />
            </div>

            <Button
              type="submit"
              loading={submitting}
              disabled={resource.operationalStatus !== 'available'}
              className="w-full"
            >
              Submit Reservation
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
