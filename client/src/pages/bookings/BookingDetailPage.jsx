import { useEffect, useState } from 'react';
import { ArrowLeft, Calendar, CheckCircle2, QrCode } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { StatusBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../context/ToastContext';
import { bookingsService } from '../../services/bookings.service';
import { qrService } from '../../services/qr.service';
import { extractErrorMessage } from '../../utils/errors';
import { formatDateTime, formatTimeRange } from '../../utils/formatters';

export function BookingDetailPage() {
  const { id } = useParams();
  const { addToast } = useToast();
  const [booking, setBooking] = useState(null);
  const [qrData, setQrData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [qrLoading, setQrLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    bookingsService
      .getById(id)
      .then((b) => {
        if (mounted) setBooking(b);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id]);

  const handleGenerateQr = async () => {
    setQrLoading(true);
    try {
      const data = await qrService.generate(id);
      setQrData(data);
    } catch (err) {
      addToast({ title: 'QR unavailable', message: extractErrorMessage(err), type: 'error' });
    } finally {
      setQrLoading(false);
    }
  };

  if (loading) {
    return <Skeleton className="h-64 w-full" />;
  }

  if (!booking) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-slate-300">Booking not found.</p>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        to="/bookings"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-cyan-400"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to My Bookings
      </Link>

      <Card className="p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <p className="font-mono text-xs text-cyan-400">{booking.resource?.code}</p>
            <h1 className="mt-1 text-xl font-bold text-slate-100">{booking.resource?.name}</h1>
          </div>
          <StatusBadge status={booking.status} />
        </div>

        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-slate-400">Time Window</p>
            <p className="mt-1 flex items-center gap-1.5 font-medium text-slate-200">
              <Calendar className="h-4 w-4 text-cyan-400" />
              {formatTimeRange(booking.startTime, booking.endTime)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Purpose</p>
            <p className="mt-1 text-slate-200">{booking.purpose}</p>
          </div>
          {booking.checkedInAt && (
            <div>
              <p className="text-xs text-slate-400">Checked In At</p>
              <p className="mt-1 text-emerald-300">{formatDateTime(booking.checkedInAt)}</p>
            </div>
          )}
          {booking.checkedOutAt && (
            <div>
              <p className="text-xs text-slate-400">Checked Out At</p>
              <p className="mt-1 text-violet-300">{formatDateTime(booking.checkedOutAt)}</p>
            </div>
          )}
          {booking.rejectionReason && (
            <div className="sm:col-span-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3">
              <p className="text-xs font-semibold text-rose-300">Rejection Reason</p>
              <p className="mt-1 text-xs text-rose-200">{booking.rejectionReason}</p>
            </div>
          )}
          {booking.cancellationReason && (
            <div className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-800/50 p-3">
              <p className="text-xs font-semibold text-slate-300">Cancellation Reason</p>
              <p className="mt-1 text-xs text-slate-400">{booking.cancellationReason}</p>
            </div>
          )}
        </div>

        {booking.status === 'approved' && (
          <div className="border-t border-slate-800 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                  <QrCode className="h-4 w-4 text-cyan-400" />
                  Check-In QR Pass
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Single-use QR pass valid from 15 minutes before start until booking end.
                </p>
              </div>
              {!qrData && (
                <Button onClick={handleGenerateQr} loading={qrLoading}>
                  Generate QR Pass
                </Button>
              )}
            </div>

            {qrData && (
              <div className="mt-5 flex flex-col items-center gap-3 rounded-xl border border-slate-800 bg-[#1B2433]/60 p-6 text-center">
                <img
                  src={qrData.qrDataUrl}
                  alt="Booking Check-In QR Code"
                  className="h-48 w-48 rounded-lg bg-white p-2"
                />
                <p className="text-xs text-slate-300">
                  Expires: <strong>{formatDateTime(qrData.expiresAt)}</strong>
                </p>
                <p className="text-[11px] text-slate-400">
                  Booking ID: <span className="font-mono text-cyan-400">{qrData.bookingId}</span>
                </p>
              </div>
            )}
          </div>
        )}

        {booking.status === 'checked_in' && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <div className="flex items-center gap-2 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>You are currently checked in. Proceed to QR Check-In to check out when done.</span>
            </div>
            <Link to="/qr-checkin">
              <Button size="sm" variant="secondary">
                Go to Check-Out
              </Button>
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}
