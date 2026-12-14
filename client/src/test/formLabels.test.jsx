import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';
import { SocketProvider } from '../context/SocketContext';
import { ToastProvider } from '../context/ToastContext';
import { authService } from '../services/auth.service';
import { bookingsService } from '../services/bookings.service';
import { maintenanceService } from '../services/maintenance.service';
import { notificationsService } from '../services/notifications.service';
import { resourcesService } from '../services/resources.service';
import { usersService } from '../services/users.service';

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => ({ on: vi.fn(), disconnect: vi.fn() })),
}));
vi.mock('../services/auth.service', () => ({
  authService: { refresh: vi.fn(), login: vi.fn(), logout: vi.fn(), updateMe: vi.fn(), changePassword: vi.fn() },
}));
vi.mock('../services/resources.service', () => ({
  resourcesService: { list: vi.fn(), create: vi.fn(), update: vi.fn(), deactivate: vi.fn() },
}));
vi.mock('../services/bookings.service', () => ({
  bookingsService: { list: vi.fn() },
}));
vi.mock('../services/maintenance.service', () => ({
  maintenanceService: { list: vi.fn(), create: vi.fn(), update: vi.fn() },
}));
vi.mock('../services/notifications.service', () => ({
  notificationsService: { list: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() },
}));
vi.mock('../services/users.service', () => ({
  usersService: { list: vi.fn(), updateRole: vi.fn() },
}));

const ADMIN = { _id: 'a1', name: 'Admin', email: 'adm@campus.edu', role: 'admin', canApproveBookings: true };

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

/** Every visible form control inside `container` must have an associated label. */
function expectEveryFieldLabelled(container) {
  const fields = container.querySelectorAll('input:not([type="hidden"]), select, textarea');
  expect(fields.length).toBeGreaterThan(0);
  for (const field of fields) {
    const labelled = field.labels?.length > 0 && [...field.labels].some((l) => l.textContent.trim());
    expect(labelled, `${field.outerHTML.slice(0, 80)} has no label`).toBe(true);
  }
}

/** getByLabelText resolves the label to the expected control, via htmlFor/id. */
function expectLabelledControl(scope, label, tagName, id) {
  const control = scope.getByLabelText(label);
  expect(control.tagName).toBe(tagName);
  expect(control).toHaveAttribute('id', id);
  expect(scope.getByText(label, { selector: 'label' })).toHaveAttribute('for', id);
}

describe('Form fields have associated accessible labels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authService.refresh.mockResolvedValue({ accessToken: 'adm-token', user: ADMIN });
    notificationsService.list.mockResolvedValue({
      notifications: [],
      unreadCount: 0,
      meta: { page: 1, limit: 15, total: 0, totalPages: 1 },
    });
    bookingsService.list.mockResolvedValue({ bookings: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } });
    resourcesService.list.mockResolvedValue({
      resources: [{ _id: 'r1', name: 'Robotics Lab', code: 'ROB-01', category: 'laboratory', operationalStatus: 'available', capacity: 30, location: { building: 'Tech Block' }, requiresApproval: true }],
      meta: { page: 1, limit: 12, total: 1, totalPages: 1 },
    });
    usersService.list.mockResolvedValue({
      users: [ADMIN, { _id: 'f1', name: 'Prof. Rao', email: 'rao@campus.edu', role: 'faculty', canApproveBookings: true, isActive: true }],
      meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
    });
    maintenanceService.list.mockResolvedValue({
      maintenanceRequests: [
        {
          _id: 'm1',
          title: 'Projector flickering',
          description: 'Left projector flickers constantly',
          status: 'open',
          priority: 'high',
          blocksResource: true,
          resource: { _id: 'r1', name: 'Robotics Lab', code: 'ROB-01' },
          reportedBy: { _id: 'u1', name: 'Aarav' },
          createdAt: new Date().toISOString(),
        },
      ],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
  });

  it('labels every field of the admin Add/Edit Resource form', async () => {
    const user = userEvent.setup();
    renderAt('/admin/resources');
    await user.click(await screen.findByRole('button', { name: /add resource/i }));

    const dialog = screen.getByRole('dialog');
    const scope = within(dialog);
    expectLabelledControl(scope, 'Name', 'INPUT', 'res-name');
    expectLabelledControl(scope, 'Code', 'INPUT', 'res-code');
    expectLabelledControl(scope, 'Category', 'SELECT', 'res-category');
    expectLabelledControl(scope, 'Capacity', 'INPUT', 'res-capacity');
    expectLabelledControl(scope, 'Status', 'SELECT', 'res-status');
    expectLabelledControl(scope, 'Building', 'INPUT', 'res-building');
    expectLabelledControl(scope, 'Floor', 'INPUT', 'res-floor');
    expectLabelledControl(scope, 'Room Number', 'INPUT', 'res-room');
    expectLabelledControl(scope, 'Description', 'TEXTAREA', 'res-description');
    expectLabelledControl(scope, 'Features (comma-separated)', 'INPUT', 'res-features');
    expect(scope.getByLabelText(/require admin\/faculty approval/i)).toHaveAttribute('id', 'res-requires-approval');
    expectEveryFieldLabelled(dialog);

    // Labels still drive the form: typing through them reaches the right inputs.
    await user.type(scope.getByLabelText('Name'), 'Maker Lab');
    await user.type(scope.getByLabelText('Code'), 'mk-01');
    expect(scope.getByLabelText('Code')).toHaveValue('MK-01');
  });

  it('labels the maintenance Manage form, including Resolution Notes', async () => {
    const user = userEvent.setup();
    renderAt('/maintenance');
    await user.click(await screen.findByRole('button', { name: /^manage$/i }));

    const dialog = screen.getByRole('dialog');
    const scope = within(dialog);
    expectLabelledControl(scope, 'Resolution Notes', 'TEXTAREA', 'mnt-edit-notes');
    expectLabelledControl(scope, 'Status', 'SELECT', 'mnt-edit-status');
    expectLabelledControl(scope, 'Priority', 'SELECT', 'mnt-edit-priority');
    expectLabelledControl(scope, 'Assign To', 'SELECT', 'mnt-edit-assignee');
    expect(scope.getByLabelText(/blocks resource bookings/i)).toHaveAttribute('id', 'mnt-edit-blocks');
    expectEveryFieldLabelled(dialog);
  });

  it('labels the maintenance Report Issue form, including the photo upload', async () => {
    const user = userEvent.setup();
    renderAt('/maintenance');
    await user.click(await screen.findByRole('button', { name: /report issue/i }));

    const dialog = screen.getByRole('dialog');
    const scope = within(dialog);
    expect(scope.getByLabelText(/optional photo/i)).toHaveAttribute('type', 'file');
    expect(scope.getByLabelText(/blocks resource usage/i)).toHaveAttribute('id', 'mnt-blocks');
    expectEveryFieldLabelled(dialog);
  });

  it('labels the profile and password fields', async () => {
    renderAt('/profile');
    await screen.findByText(/change password/i, { selector: 'h2' });
    expectLabelledControl(screen, 'Full Name', 'INPUT', 'profile-name');
    expectLabelledControl(screen, 'Department', 'INPUT', 'profile-department');
    expectLabelledControl(screen, 'Current Password', 'INPUT', 'profile-current-password');
    expectLabelledControl(screen, 'New Password', 'INPUT', 'profile-new-password');
    expect(screen.getByLabelText(/student \/ employee id/i)).toHaveAttribute('id', 'profile-student-id');
  });

  it('labels the user management search and role filter without visible text changes', async () => {
    renderAt('/admin/users');
    await screen.findByText('Prof. Rao');
    const search = screen.getByLabelText('Search users');
    expect(search).toHaveAttribute('id', 'users-search');
    expect(search).toHaveAttribute('placeholder', 'Search name, email, ID...');
    expect(screen.getByLabelText('Filter by role').tagName).toBe('SELECT');
    expect(screen.getByText('Search users', { selector: 'label' })).toHaveClass('sr-only');
  });
});
