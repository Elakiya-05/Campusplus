import { ActivityLog } from '../models/ActivityLog.js';

/**
 * Record an audit log entry without breaking the primary request flow on log failure.
 */
export async function logActivity({ actor = null, action, entityType, entityId = null, metadata = {}, ipAddress = '' }) {
  try {
    await ActivityLog.create({
      actor,
      action,
      entityType,
      entityId,
      metadata,
      ipAddress,
    });
  } catch (err) {
    // Audit logging should not crash user-facing flows, but we surface it to server logs.
    console.error('ActivityLog write error:', err.message);
  }
}
