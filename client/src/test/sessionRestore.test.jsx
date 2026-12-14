import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';
import { SocketProvider } from '../context/SocketContext';
import { ToastProvider } from '../context/ToastContext';
import { authService } from '../services/auth.service';
import { bookingsService } from '../services/bookings.service';
import { notificationsService } from '../services/notifications.service';
import { resourcesService } from '../services/resources.service';

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => ({ on: vi.fn(), disconnect: vi.fn() })),
}));
vi.mock('../services/auth.service', () => ({
  authService: { refresh: vi.fn(), login: vi.fn(), logout: vi.fn() },
}));
vi.mock('../services/bookings.service', () => ({ bookingsService: { list: vi.fn() } }));
vi.mock('../services/resources.service', () => ({ resourcesService: { list: vi.fn() } }));
vi.mock('../services/notifications.service', () => ({
  notificationsService: { list: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() },
}));

const STUDENT = { _id: 'u1', name: 'Aarav', email: 'aarav@campus.edu', role: 'student' };

function refreshFailure(status, code, message) {
  return Object.assign(new Error(message), {
    response: { status, data: { success: false, error: { code, message } } },
  });
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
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

describe('Session restore on page load', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    bookingsService.list.mockResolvedValue({ bookings: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } });
    resourcesService.list.mockResolvedValue({ resources: [], meta: { page: 1, limit: 9, total: 0, totalPages: 1 } });
    notificationsService.list.mockResolvedValue({
      notifications: [],
      unreadCount: 0,
      meta: { page: 1, limit: 15, total: 0, totalPages: 1 },
    });
  });

  it('shows a retry notice instead of the login page when the refresh is rate limited', async () => {
    const user = userEvent.setup();
    authService.refresh
      .mockRejectedValueOnce(refreshFailure(429, 'RATE_LIMIT_EXCEEDED', 'Too many authentication attempts. Please try again later.'))
      .mockResolvedValueOnce({ accessToken: 'stu-token', user: STUDENT });

    renderAt('/dashboard');

    const notice = await screen.findByRole('alert');
    expect(notice).toHaveTextContent(/couldn.t restore your session/i);
    expect(notice).toHaveTextContent(/too many authentication attempts/i);
    expect(screen.queryByText(/sign in to your account/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText(/welcome back, aarav/i)).toBeInTheDocument();
  });

  it('shows the retry notice for a network failure too', async () => {
    authService.refresh.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }));
    renderAt('/dashboard');
    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the campuspulse api/i);
  });

  it('still sends the user to the login page when the session has ended (401)', async () => {
    authService.refresh.mockRejectedValueOnce(refreshFailure(401, 'REFRESH_TOKEN_EXPIRED', 'Session expired. Please log in again.'));
    renderAt('/dashboard');
    expect(await screen.findByText(/sign in to your account/i)).toBeInTheDocument();
    expect(screen.queryByText(/couldn.t restore your session/i)).not.toBeInTheDocument();
  });

  it('lets the user choose to go to the sign-in page from the notice', async () => {
    const user = userEvent.setup();
    authService.refresh.mockRejectedValueOnce(refreshFailure(429, 'RATE_LIMIT_EXCEEDED', 'Too many authentication attempts. Please try again later.'));
    renderAt('/dashboard');

    await user.click(await screen.findByRole('link', { name: /go to sign in/i }));
    expect(await screen.findByText(/sign in to your account/i)).toBeInTheDocument();
  });
});
