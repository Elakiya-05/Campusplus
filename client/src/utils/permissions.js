export function isAdmin(user) {
  return user?.role === 'admin';
}

export function isFaculty(user) {
  return user?.role === 'faculty';
}

export function canApproveBookings(user) {
  return user?.role === 'admin' || (user?.role === 'faculty' && user?.canApproveBookings === true);
}

export function canViewAnalytics(user) {
  return user?.role === 'admin' || user?.role === 'faculty';
}

export function getDashboardPath(role) {
  if (role === 'admin') return '/admin';
  if (role === 'faculty') return '/faculty';
  return '/dashboard';
}
