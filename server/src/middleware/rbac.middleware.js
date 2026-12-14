import { AppError } from '../utils/AppError.js';

/**
 * Restricts route access to users whose role is in the allowed list.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'AUTH_REQUIRED', 'Authentication is required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action')
      );
    }

    return next();
  };
}

/**
 * Allows admins or faculty members explicitly granted booking approval privileges.
 */
export function requireBookingApprover(req, _res, next) {
  if (!req.user) {
    return next(new AppError(401, 'AUTH_REQUIRED', 'Authentication is required'));
  }

  const isAdmin = req.user.role === 'admin';
  const isDelegatedFaculty = req.user.role === 'faculty' && req.user.canApproveBookings === true;

  if (!isAdmin && !isDelegatedFaculty) {
    return next(
      new AppError(403, 'FORBIDDEN', 'Booking approval privileges are required')
    );
  }

  return next();
}
