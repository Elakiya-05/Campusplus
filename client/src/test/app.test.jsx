import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isSessionEndedError } from '../api/axios';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';
import { SocketProvider } from '../context/SocketContext';
import { ToastProvider } from '../context/ToastContext';
import { extractErrorMessage } from '../utils/errors';
import { analyticsService } from '../services/analytics.service';
import { authService } from '../services/auth.service';
import { bookingsService } from '../services/bookings.service';
import { maintenanceService } from '../services/maintenance.service';
import { notificationsService } from '../services/notifications.service';
import { qrService } from '../services/qr.service';
import { resourcesService } from '../services/resources.service';

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => ({
    on: vi.fn(),
    disconnect: vi.fn(),
  })),
}));

vi.mock('../services/auth.service', () => ({
  authService: {
    refresh: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    getMe: vi.fn(),
    updateMe: vi.fn(),
    changePassword: vi.fn(),
  },
}));

vi.mock('../services/resources.service', () => ({
  resourcesService: {
    list: vi.fn(),
    getById: vi.fn(),
    getAvailability: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: vi.fn(),
  },
}));

vi.mock('../services/bookings.service', () => ({
  bookingsService: {
    list: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
    cancel: vi.fn(),
  },
}));

vi.mock('../services/qr.service', () => ({
  qrService: {
    generate: vi.fn(),
    verify: vi.fn(),
    checkOut: vi.fn(),
  },
}));

vi.mock('../services/maintenance.service', () => ({
  maintenanceService: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('../services/notifications.service', () => ({
  notificationsService: {
    list: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
  },
}));

vi.mock('../services/analytics.service', () => ({
  analyticsService: {
    getOverview: vi.fn(),
  },
}));

function renderApp(initialEntries = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <AppRoutes />
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Phase 4: CampusPulse React Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authService.refresh.mockRejectedValue(new Error('No session'));
    notificationsService.list.mockResolvedValue({
      notifications: [],
      unreadCount: 0,
      meta: { page: 1, limit: 15, total: 0, totalPages: 1 },
    });
    bookingsService.list.mockResolvedValue({
      bookings: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
    });
    resourcesService.list.mockResolvedValue({
      resources: [],
      meta: { page: 1, limit: 9, total: 0, totalPages: 1 },
    });
  });

  it('redirects unauthenticated users to /login and logs in a student', async () => {
    const user = userEvent.setup();
    authService.login.mockResolvedValue({
      accessToken: 'test-access-token',
      user: { _id: 'u1', name: 'Aarav', email: 'aarav@campus.edu', role: 'student' },
    });

    renderApp(['/dashboard']);

    expect(await screen.findByText(/sign in to your account/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/campus email/i), 'aarav@campus.edu');
    await user.type(screen.getByLabelText(/password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/welcome back, aarav/i)).toBeInTheDocument();
  });

  it('renders registration without admin role selection and registers a student', async () => {
    const user = userEvent.setup();
    authService.register.mockResolvedValue({
      accessToken: 'reg-token',
      user: { _id: 'u2', name: 'Maya', email: 'maya@campus.edu', role: 'student' },
    });

    renderApp(['/register']);

    expect(await screen.findByText(/create student account/i)).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /admin/i })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/full name/i), 'Maya');
    await user.type(screen.getByLabelText(/campus email/i), 'maya@campus.edu');
    await user.type(screen.getByLabelText(/password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(authService.register).toHaveBeenCalledTimes(1));
  });

  it('enforces role-based navigation for student vs admin', async () => {
    authService.refresh.mockResolvedValue({
      accessToken: 'stu-token',
      user: { _id: 'u1', name: 'Student', email: 'stu@campus.edu', role: 'student' },
    });

    const { unmount } = renderApp(['/dashboard']);
    const exploreLinks = await screen.findAllByRole('link', { name: /explore resources/i });
    expect(exploreLinks.length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/user management/i)).not.toBeInTheDocument();
    unmount();

    authService.refresh.mockResolvedValue({
      accessToken: 'adm-token',
      user: { _id: 'a1', name: 'Admin', email: 'adm@campus.edu', role: 'admin', canApproveBookings: true },
    });
    analyticsService.getOverview.mockResolvedValue({
      resources: { total: 5, available: 4, maintenance: 1 },
      bookings: { total: 10, active: 3, pendingApprovals: 2 },
      maintenance: { open: 1, assigned: 0, inProgress: 0, resolved: 2, blockingCount: 1 },
      trends: [],
      utilization: [],
    });

    renderApp(['/admin']);
    expect(
      await screen.findByText(/admin operations center/i, {}, { timeout: 5000 })
    ).toBeInTheDocument();
    expect(screen.getByText(/user management/i)).toBeInTheDocument();
    expect(screen.getAllByText(/manage resources/i).length).toBeGreaterThanOrEqual(1);
  });

  it('filters resources in ResourceExplorerPage', async () => {
    const user = userEvent.setup();
    authService.refresh.mockResolvedValue({
      accessToken: 'stu-token',
      user: { _id: 'u1', name: 'Student', email: 'stu@campus.edu', role: 'student' },
    });
    resourcesService.list.mockResolvedValue({
      resources: [
        {
          _id: 'r1',
          name: 'Robotics Lab',
          code: 'ROB-01',
          category: 'laboratory',
          operationalStatus: 'available',
          capacity: 30,
          location: { building: 'Tech Block', roomNumber: '101' },
          features: ['GPU'],
        },
      ],
      meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
    });

    renderApp(['/resources']);
    expect(await screen.findByText('Robotics Lab')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/filter by category/i), 'laboratory');
    await waitFor(() =>
      expect(resourcesService.list).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'laboratory' })
      )
    );
  });

  it('displays conflict errors on booking creation in ResourceDetailPage', async () => {
    const user = userEvent.setup();
    authService.refresh.mockResolvedValue({
      accessToken: 'stu-token',
      user: { _id: 'u1', name: 'Student', email: 'stu@campus.edu', role: 'student' },
    });
    resourcesService.getById.mockResolvedValue({
      _id: 'r1',
      name: 'Robotics Lab',
      code: 'ROB-01',
      category: 'laboratory',
      operationalStatus: 'available',
      capacity: 30,
      requiresApproval: true,
      location: { building: 'Tech Block', roomNumber: '101' },
      features: [],
    });
    resourcesService.getAvailability.mockResolvedValue({ occupiedSlots: [] });
    bookingsService.create.mockRejectedValue({
      response: {
        data: { error: { code: 'BOOKING_CONFLICT', message: 'Resource is already reserved for the requested time window' } },
      },
    });

    renderApp(['/resources/r1']);
    expect(await screen.findByText('Robotics Lab')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/purpose/i), 'Testing conflict handling');
    await user.click(screen.getByRole('button', { name: /submit reservation/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/already reserved/i);
  });

  it('verifies QR token and shows success feedback in QRCheckInPage', async () => {
    const user = userEvent.setup();
    authService.refresh.mockResolvedValue({
      accessToken: 'stu-token',
      user: { _id: 'u1', name: 'Student', email: 'stu@campus.edu', role: 'student' },
    });
    qrService.verify.mockResolvedValue({
      _id: 'b1',
      status: 'checked_in',
      resource: { name: 'Robotics Lab' },
      checkedInAt: new Date().toISOString(),
    });

    renderApp(['/qr-checkin']);
    await user.type(await screen.findByLabelText(/booking id$/i), '507f1f77bcf86cd799439011');
    await user.type(screen.getByLabelText(/qr token/i), 'a'.repeat(64));
    await user.click(screen.getByRole('button', { name: /verify & check in/i }));

    expect(await screen.findByText(/checked in successfully/i)).toBeInTheDocument();
  });

  it('submits maintenance report in MaintenancePage', async () => {
    const user = userEvent.setup();
    authService.refresh.mockResolvedValue({
      accessToken: 'stu-token',
      user: { _id: 'u1', name: 'Student', email: 'stu@campus.edu', role: 'student' },
    });
    resourcesService.list.mockResolvedValue({
      resources: [{ _id: 'r1', name: 'Robotics Lab', code: 'ROB-01' }],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
    maintenanceService.list.mockResolvedValue({
      maintenanceRequests: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });
    maintenanceService.create.mockResolvedValue({
      maintenanceRequest: { _id: 'm1', title: 'Broken monitor' },
      affectedApprovedBookingsCount: 0,
    });

    renderApp(['/maintenance']);
    await user.click(await screen.findByRole('button', { name: /report issue/i }));
    await user.selectOptions(screen.getByLabelText(/^resource$/i), 'r1');
    await user.type(screen.getByLabelText(/issue title/i), 'Broken monitor');
    await user.type(screen.getByLabelText(/description/i), 'Display does not power on');
    await user.click(screen.getByRole('button', { name: /submit report/i }));

    await waitFor(() => expect(maintenanceService.create).toHaveBeenCalledTimes(1));
  });

  it('marks notifications as read in NotificationsPage', async () => {
    const user = userEvent.setup();
    authService.refresh.mockResolvedValue({
      accessToken: 'stu-token',
      user: { _id: 'u1', name: 'Student', email: 'stu@campus.edu', role: 'student' },
    });
    notificationsService.list.mockResolvedValue({
      notifications: [
        {
          _id: 'n1',
          title: 'Booking Approved',
          message: 'Your Robotics Lab booking is approved.',
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      ],
      unreadCount: 1,
      meta: { page: 1, limit: 15, total: 1, totalPages: 1 },
    });
    notificationsService.markRead.mockResolvedValue({ _id: 'n1', isRead: true });

    renderApp(['/notifications']);
    expect(await screen.findByText('Your Robotics Lab booking is approved.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^mark read$/i }));
    await waitFor(() => expect(notificationsService.markRead).toHaveBeenCalledWith('n1'));
  });

  it('renders AnalyticsPage with real aggregation metrics', async () => {
    authService.refresh.mockResolvedValue({
      accessToken: 'adm-token',
      user: { _id: 'a1', name: 'Admin', email: 'adm@campus.edu', role: 'admin' },
    });
    analyticsService.getOverview.mockResolvedValue({
      resources: { total: 12, available: 10, maintenance: 2, deactivated: 0 },
      bookings: {
        total: 25,
        active: 8,
        pendingApprovals: 3,
        cancellationRate: 12,
        rejectionRate: 4,
        byStatus: { approved: 15, pending: 3, cancelled: 3 },
      },
      maintenance: { total: 4, open: 1, assigned: 1, inProgress: 0, resolved: 2, blockingCount: 1 },
      topResources: [{ resourceId: 'r1', name: 'Robotics Lab', code: 'ROB-01', bookingCount: 10, totalHours: 20 }],
      utilization: [{ resourceId: 'r1', code: 'ROB-01', utilizationPercent: 45 }],
      trends: [{ period: '2026-12-14', total: 5, approved: 4 }],
    });

    renderApp(['/analytics']);
    expect(await screen.findByText(/campus analytics/i)).toBeInTheDocument();
    expect(screen.getByText('12%')).toBeInTheDocument();
    expect(screen.getByText('Robotics Lab')).toBeInTheDocument();
  });

  it('handles HTTP 429 Retry-After gracefully on login without ending active sessions', async () => {
    const user = userEvent.setup();
    const rateLimitError = {
      response: {
        status: 429,
        headers: { 'retry-after': '45' },
        data: {
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many login attempts for this account.',
            retryAfterSeconds: 45,
          },
        },
      },
    };

    expect(isSessionEndedError(rateLimitError)).toBe(false);
    expect(extractErrorMessage(rateLimitError)).toContain('45 seconds');

    authService.login.mockRejectedValue(rateLimitError);
    renderApp(['/login']);

    await user.type(await screen.findByLabelText(/campus email/i), 'aarav@campus.edu');
    await user.type(screen.getByLabelText(/password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/45 seconds/i);
  });
});
