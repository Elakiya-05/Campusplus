import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ToastProvider } from './context/ToastContext';
import { AuthLayout } from './layouts/AuthLayout';
import { DashboardLayout } from './layouts/DashboardLayout';
import { ApproverRoute, ProtectedRoute, RoleRoute } from './routes/ProtectedRoute';
import { getDashboardPath } from './utils/permissions';

// Route-level code splitting
const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const StudentDashboard = lazy(() =>
  import('./pages/student/StudentDashboard').then((m) => ({ default: m.StudentDashboard }))
);
const FacultyDashboard = lazy(() =>
  import('./pages/faculty/FacultyDashboard').then((m) => ({ default: m.FacultyDashboard }))
);
const AdminDashboard = lazy(() =>
  import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/admin/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const ResourceManagementPage = lazy(() =>
  import('./pages/admin/ResourceManagementPage').then((m) => ({
    default: m.ResourceManagementPage,
  }))
);
const UserManagementPage = lazy(() =>
  import('./pages/admin/UserManagementPage').then((m) => ({ default: m.UserManagementPage }))
);
const ResourceExplorerPage = lazy(() =>
  import('./pages/resources/ResourceExplorerPage').then((m) => ({
    default: m.ResourceExplorerPage,
  }))
);
const ResourceDetailPage = lazy(() =>
  import('./pages/resources/ResourceDetailPage').then((m) => ({
    default: m.ResourceDetailPage,
  }))
);
const MyBookingsPage = lazy(() =>
  import('./pages/bookings/MyBookingsPage').then((m) => ({ default: m.MyBookingsPage }))
);
const BookingDetailPage = lazy(() =>
  import('./pages/bookings/BookingDetailPage').then((m) => ({ default: m.BookingDetailPage }))
);
const BookingApprovalsPage = lazy(() =>
  import('./pages/bookings/BookingApprovalsPage').then((m) => ({
    default: m.BookingApprovalsPage,
  }))
);
const QRCheckInPage = lazy(() =>
  import('./pages/bookings/QRCheckInPage').then((m) => ({ default: m.QRCheckInPage }))
);
const MaintenancePage = lazy(() =>
  import('./pages/maintenance/MaintenancePage').then((m) => ({ default: m.MaintenancePage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  }))
);
const ProfilePage = lazy(() =>
  import('./pages/profile/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/errors/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
    </div>
  );
}

function RootRedirect() {
  const { user, isAuthenticated, loading } = useAuth();
  if (loading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={getDashboardPath(user?.role)} replace />;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<RootRedirect />} />

        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route element={<RoleRoute allowedRoles={['student']} />}>
              <Route path="/dashboard" element={<StudentDashboard />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={['faculty']} />}>
              <Route path="/faculty" element={<FacultyDashboard />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={['admin']} />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/resources" element={<ResourceManagementPage />} />
              <Route path="/admin/users" element={<UserManagementPage />} />
            </Route>

            <Route path="/resources" element={<ResourceExplorerPage />} />
            <Route path="/resources/:id" element={<ResourceDetailPage />} />
            <Route path="/bookings" element={<MyBookingsPage />} />
            <Route path="/bookings/:id" element={<BookingDetailPage />} />
            <Route path="/qr-checkin" element={<QRCheckInPage />} />
            <Route path="/maintenance" element={<MaintenancePage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/profile" element={<ProfilePage />} />

            <Route element={<ApproverRoute />}>
              <Route path="/approvals" element={<BookingApprovalsPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={['admin', 'faculty']} />}>
              <Route path="/analytics" element={<AnalyticsPage />} />
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <AppRoutes />
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
