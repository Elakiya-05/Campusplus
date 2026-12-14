# CampusPulse Architecture

## 1. System Overview

CampusPulse follows a decoupled client-server architecture:
- **Frontend (`client/`)**: React + Vite SPA using route-level `React.lazy` code splitting, Tailwind CSS dark SaaS theme, in-memory access token + Axios refresh interceptor, and a JWT-authenticated Socket.IO client.
- **Backend (`server/`)**: Modular **MVC + Service Layer** Express application under `/api/v1`:
  - `routes/` → `middleware/` (auth, RBAC, Zod validation, rate limiting, upload) → `controllers/` (HTTP I/O) → `services/` (business rules, MongoDB transactions, aggregations, notifications) → `models/` (Mongoose schemas & indexes).

## 2. Data Models

1. **User**: `name`, `email` (unique), `passwordHash` (`select: false`), `role` (`student|faculty|admin`), `canApproveBookings`, `isActive`, `refreshTokenHash` (`select: false`).
2. **Resource**: `name`, `code` (unique), `category`, `location`, `capacity`, `features`, `operationalStatus` (`available|maintenance|deactivated`), `requiresApproval`, `lockVersion`.
3. **Booking**: `resource`, `user`, `purpose`, `startTime` (UTC), `endTime` (UTC), `status`, `reviewedBy`, `reviewedAt`, `rejectionReason`, `cancellationReason`, `qrTokenHash` (`select: false`), `qrExpiresAt`, `qrUsedAt`, `checkedInAt`, `checkedOutAt`, `reminderSent`.
4. **MaintenanceRequest**: `resource`, `reportedBy`, `title`, `description`, `priority`, `status`, `assignedTo`, `imageUrl`, `blocksResource`, `resolutionNotes`, `resolvedAt`.
5. **Notification**: `recipient`, `type`, `title`, `message`, `relatedEntity`, `isRead`, `readAt`.
6. **ActivityLog**: `actor`, `action`, `entityType`, `entityId`, `metadata`, `ipAddress`.

## 3. Key Engineering Decisions

- **Concurrent Booking Safety**: `createBooking` and `approveBooking` execute inside `mongoose.startSession()` + `session.withTransaction()`, incrementing `Resource.lockVersion` inside the transaction to serialize concurrent writes for the same resource and prevent phantom overlaps.
- **Strict Booking State Transitions**: Enforced via `ALLOWED_TRANSITIONS` in `booking.service.js` and atomic `qrUsedAt: null` updates in `qr.service.js`.
- **Safe Maintenance Handling**: Blocking maintenance prevents new reservations (`409 RESOURCE_UNAVAILABLE`) without silently cancelling existing approved bookings. Availability is restored only when zero unresolved blocking maintenance requests remain.
- **Auth & Token Rotation**: Short-lived JWT access tokens are kept in React memory; rotating refresh tokens are stored as SHA-256 hashes in MongoDB and delivered via `HttpOnly` cookies.
