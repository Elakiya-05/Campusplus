import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, CheckCircle2, LogOut, QrCode, XCircle } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { qrService } from '../../services/qr.service';
import { extractErrorMessage } from '../../utils/errors';
import { formatDateTime } from '../../utils/formatters';

export function QRCheckInPage() {
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const scannerRef = useRef(null);

  const [bookingId, setBookingId] = useState('');
  const [token, setToken] = useState('');
  const [checkoutBookingId, setCheckoutBookingId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [verifyError, setVerifyError] = useState('');

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const submitVerification = async (id, qrToken) => {
    setVerifyError('');
    setResult(null);
    setSubmitting(true);
    try {
      const booking = await qrService.verify({ bookingId: id.trim(), token: qrToken.trim() });
      setResult(booking);
      setCheckoutBookingId(booking._id);
    } catch (err) {
      setVerifyError(extractErrorMessage(err, 'QR verification failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    try {
      const html5QrCode = new Html5Qrcode('qr-reader-container');
      scannerRef.current = html5QrCode;
      setScanning(true);

      await html5QrCode.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          try {
            const parsed = JSON.parse(decodedText);
            if (parsed.bookingId && parsed.token) {
              setBookingId(parsed.bookingId);
              setToken(parsed.token);
              await stopCamera();
              await submitVerification(parsed.bookingId, parsed.token);
            }
          } catch {
            setVerifyError('Scanned QR code is not a valid CampusPulse pass.');
          }
        },
        () => {}
      );
    } catch (err) {
      setScanning(false);
      setCameraError(
        err?.message || 'Camera permission denied or no camera device available.'
      );
    }
  };

  const handleManualVerify = async (e) => {
    e.preventDefault();
    await submitVerification(bookingId, token);
  };

  const handleCheckOut = async (e) => {
    e.preventDefault();
    if (!checkoutBookingId.trim()) return;
    setVerifyError('');
    setSubmitting(true);
    try {
      const booking = await qrService.checkOut(checkoutBookingId.trim());
      setResult(booking);
    } catch (err) {
      setVerifyError(extractErrorMessage(err, 'Check-out failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">QR Check-In & Check-Out</h1>
        <p className="mt-1 text-sm text-slate-400">
          Scan a reservation QR pass or verify manually. Server enforces ownership, time window, and one-time use.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <QrCode className="h-4 w-4 text-cyan-400" />
              Camera Scanner
            </h2>
            {!scanning ? (
              <Button size="sm" onClick={startCamera}>
                <Camera className="h-4 w-4" />
                Start Camera
              </Button>
            ) : (
              <Button size="sm" variant="danger" onClick={stopCamera}>
                <CameraOff className="h-4 w-4" />
                Stop Camera
              </Button>
            )}
          </div>

          <div
            id="qr-reader-container"
            className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-700 bg-[#090D16] text-xs text-slate-500"
          >
            {!scanning && 'Camera preview will appear here when started.'}
          </div>

          {cameraError && (
            <div
              role="alert"
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300"
            >
              {cameraError}
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="text-base font-semibold text-slate-100">Manual QR Verification</h2>
            <form onSubmit={handleManualVerify} className="mt-4 space-y-3">
              <div>
                <label htmlFor="qr-booking-id" className="block text-xs font-medium text-slate-300">
                  Booking ID
                </label>
                <input
                  id="qr-booking-id"
                  type="text"
                  required
                  value={bookingId}
                  onChange={(e) => setBookingId(e.target.value)}
                  placeholder="24-character Booking ID"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 font-mono focus-ring"
                />
              </div>
              <div>
                <label htmlFor="qr-token" className="block text-xs font-medium text-slate-300">
                  QR Token
                </label>
                <input
                  id="qr-token"
                  type="password"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="64-character hex token"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 font-mono focus-ring"
                />
              </div>
              <Button type="submit" loading={submitting} className="w-full">
                Verify & Check In
              </Button>
            </form>
          </Card>

          <Card className="p-6">
            <h2 className="text-base font-semibold text-slate-100">Check-Out</h2>
            <form onSubmit={handleCheckOut} className="mt-3 flex gap-2">
              <input
                type="text"
                required
                aria-label="Booking ID for checkout"
                value={checkoutBookingId}
                onChange={(e) => setCheckoutBookingId(e.target.value)}
                placeholder="Booking ID to check out..."
                className="flex-1 rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 font-mono focus-ring"
              />
              <Button type="submit" variant="violet" loading={submitting}>
                <LogOut className="h-4 w-4" />
                Check Out
              </Button>
            </form>
          </Card>
        </div>
      </div>

      {verifyError && (
        <Card className="border-rose-500/40 bg-rose-500/10 p-4">
          <div className="flex items-start gap-3 text-rose-300">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="text-sm font-semibold">Verification Failed</p>
              <p className="text-xs">{verifyError}</p>
            </div>
          </div>
        </Card>
      )}

      {result && (
        <Card className="border-emerald-500/40 bg-emerald-500/10 p-4">
          <div className="flex items-start gap-3 text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="text-sm font-semibold">
                {result.status === 'completed' ? 'Checked Out Successfully' : 'Checked In Successfully'}
              </p>
              <p className="mt-1 text-xs">
                Resource: <strong>{result.resource?.name}</strong> · Status:{' '}
                <strong className="capitalize">{result.status.replace('_', ' ')}</strong>
              </p>
              {result.checkedInAt && (
                <p className="text-xs opacity-80">
                  Checked In: {formatDateTime(result.checkedInAt)}
                </p>
              )}
              {result.checkedOutAt && (
                <p className="text-xs opacity-80">
                  Checked Out: {formatDateTime(result.checkedOutAt)}
                </p>
              )}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
