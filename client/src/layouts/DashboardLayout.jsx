import { useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  CalendarCheck2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Cpu,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Settings,
  SlidersHorizontal,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { NotificationDropdown } from '../components/notifications/NotificationDropdown';
import { useAuth } from '../context/AuthContext';
import { canApproveBookings, canViewAnalytics, isAdmin } from '../utils/permissions';

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    {
      label: 'Dashboard',
      to: user?.role === 'admin' ? '/admin' : user?.role === 'faculty' ? '/faculty' : '/dashboard',
      icon: LayoutDashboard,
      show: true,
    },
    { label: 'Explore Resources', to: '/resources', icon: Boxes, show: true },
    { label: 'My Bookings', to: '/bookings', icon: CalendarCheck2, show: true },
    {
      label: 'Booking Approvals',
      to: '/approvals',
      icon: CheckSquare,
      show: canApproveBookings(user),
    },
    { label: 'QR Check-In', to: '/qr-checkin', icon: QrCode, show: true },
    { label: 'Maintenance', to: '/maintenance', icon: Wrench, show: true },
    {
      label: 'Analytics',
      to: '/analytics',
      icon: BarChart3,
      show: canViewAnalytics(user),
    },
    {
      label: 'Manage Resources',
      to: '/admin/resources',
      icon: SlidersHorizontal,
      show: isAdmin(user),
    },
    {
      label: 'User Management',
      to: '/admin/users',
      icon: Users,
      show: isAdmin(user),
    },
    { label: 'Notifications', to: '/notifications', icon: Bell, show: true },
    { label: 'Profile & Settings', to: '/profile', icon: Settings, show: true },
  ].filter((item) => item.show);

  const renderNav = (onNavigate) => (
    <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Main navigation">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/admin' || item.to === '/faculty' || item.to === '/dashboard'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-ring ${
                isActive
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:bg-[#1B2433] hover:text-slate-100 border border-transparent'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[#090D16] text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r border-slate-800 bg-[#111827] transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
              <Cpu className="h-4 w-4" />
            </div>
            {!collapsed && (
              <span className="truncate text-base font-bold tracking-tight text-slate-100">
                CampusPulse
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 focus-ring"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {renderNav(undefined)}

        <div className="border-t border-slate-800 p-3">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/10 focus-ring"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-slate-800 bg-[#111827]">
            <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
              <span className="text-base font-bold text-slate-100">CampusPulse</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNav(() => setMobileOpen(false))}
            <div className="border-t border-slate-800 p-3">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/10"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-800 bg-[#090D16]/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Smart Campus Resource Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NotificationDropdown />
            <Link
              to="/profile"
              className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-[#1B2433] px-3 py-1.5 hover:border-slate-700 focus-ring"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-500/20 text-xs font-bold text-violet-300">
                {user?.name?.charAt(0)?.toUpperCase() || 'U'}
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold text-slate-100 leading-tight">{user?.name}</p>
                <p className="text-[10px] capitalize text-cyan-400 leading-tight">{user?.role}</p>
              </div>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
