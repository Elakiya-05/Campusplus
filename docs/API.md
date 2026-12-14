# CampusPulse API Documentation (v1)

Base URL: `/api/v1`

## Response Contract

### Success
```json
{
  "success": true,
  "message": "Human-readable status message",
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "totalPages": 3
  }
}
```

### Error
```json
{
  "success": false,
  "error": {
    "code": "MACHINE_READABLE_CODE",
    "message": "Human-readable error message",
    "details": {}
  }
}
```

---

## 1. Health

### `GET /api/v1/health`
- **Access**: Public
- **Response (`200` / `503`)**: Returns API and MongoDB connection health.

---

## 2. Authentication (`/api/v1/auth`)

### `POST /api/v1/auth/register`
- **Access**: Public (Rate-limited)
- **Body**: `{ name, email, password, department?, studentOrEmployeeId? }`
- **Notes**: Public registration always creates a `student` account (`canApproveBookings: false`). Any client-supplied `role` is ignored. Sets `httpOnly` `cp_refresh_token` cookie and returns `{ user, accessToken }`.

### `POST /api/v1/auth/login`
- **Access**: Public (Rate-limited)
- **Body**: `{ email, password }`
- **Response (`200`)**: Sets `cp_refresh_token` cookie and returns `{ user, accessToken }`.

### `POST /api/v1/auth/refresh`
- **Access**: Cookie (`cp_refresh_token`, Rate-limited)
- **Response (`200`)**: Rotates refresh token, updates cookie, and returns `{ user, accessToken }`. Reuse of an already-rotated token revokes the active session (`401 INVALID_REFRESH_TOKEN`).

### `POST /api/v1/auth/logout`
- **Access**: Public / Cookie
- **Response (`200`)**: Revokes refresh token in DB and clears `cp_refresh_token` cookie.

### `GET /api/v1/auth/me`
- **Access**: Authenticated (`Bearer <accessToken>`)
- **Response (`200`)**: Returns `{ user }`.

### `PATCH /api/v1/auth/me`
- **Access**: Authenticated
- **Body**: `{ name?, department?, studentOrEmployeeId? }`
- **Response (`200`)**: Returns updated `{ user }`.

### `PATCH /api/v1/auth/me/password`
- **Access**: Authenticated
- **Body**: `{ currentPassword, newPassword }`
- **Response (`200`)**: Updates password hash, revokes active refresh session, clears refresh cookie.

---

## 3. Users (`/api/v1/users`)

### `GET /api/v1/users`
- **Access**: Admin only
- **Query**: `page`, `limit`, `role` (`student|faculty|admin`), `isActive` (`true|false`), `search`
- **Response (`200`)**: Paginated `{ users }` with `meta`.

### `PATCH /api/v1/users/:id/role`
- **Access**: Admin only
- **Body**: `{ role?, canApproveBookings?, isActive? }`
- **Notes**: Admins cannot modify their own role or active status (`400 CANNOT_MODIFY_OWN_ACCESS`). Students cannot be granted `canApproveBookings`.

---

## 4. Resources (`/api/v1/resources`)

### `GET /api/v1/resources`
- **Access**: Authenticated
- **Query**: `page`, `limit`, `category` (`laboratory|classroom|seminar_hall|computer|equipment`), `operationalStatus` (`available|maintenance|deactivated`), `minCapacity`, `search`
- **Response (`200`)**: Paginated `{ resources }` with `meta`.

### `GET /api/v1/resources/:id`
- **Access**: Authenticated
- **Response (`200`)**: Returns `{ resource }`.

### `GET /api/v1/resources/:id/availability`
- **Access**: Authenticated
- **Query**: `date` (`YYYY-MM-DD`) OR `startTime` & `endTime` (ISO-8601 UTC)
- **Response (`200`)**: Returns `{ resourceId, operationalStatus, windowStart, windowEnd, isAvailableForWindow, occupiedSlots }`.

### `POST /api/v1/resources`
- **Access**: Admin only
- **Body**: `{ name, code, category, description?, location: { building, floor?, roomNumber? }, capacity, features?, imageUrl?, operationalStatus?, requiresApproval? }`
- **Response (`201`)**: Returns `{ resource }`. Returns `409 RESOURCE_CODE_EXISTS` if `code` is taken.

### `PATCH /api/v1/resources/:id`
- **Access**: Admin only
- **Body**: Partial resource fields.
- **Response (`200`)**: Returns updated `{ resource }`.

### `DELETE /api/v1/resources/:id`
- **Access**: Admin only
- **Response (`200`)**: Soft-deactivates resource (`operationalStatus: "deactivated"`).

---

## 5. Bookings (`/api/v1/bookings`)

### `GET /api/v1/bookings`
- **Access**: Authenticated
- **Query**: `page`, `limit`, `status`, `resourceId`, `userId` (Admin/Approver only), `from`, `to`
- **Notes**: Students and non-approver faculty only receive their own bookings. Admins and delegated faculty approvers can view all bookings.

### `GET /api/v1/bookings/:id`
- **Access**: Owner, Admin, or Delegated Faculty Approver
- **Response (`200`)**: Returns `{ booking }`.

### `POST /api/v1/bookings`
- **Access**: Authenticated
- **Body**: `{ resourceId, purpose, startTime, endTime }` (ISO-8601 UTC)
- **Conflict & Concurrency Rules**:
  - Executes inside a MongoDB transaction and serializes concurrent requests via a write lock on the target `Resource` document.
  - Rejects past (`400 PAST_BOOKING_TIME`) or inverted (`400 INVALID_TIME_RANGE`) ranges.
  - Rejects `maintenance` or `deactivated` resources (`409 RESOURCE_UNAVAILABLE`).
  - Rejects overlapping `pending`, `approved`, or `checked_in` bookings (`409 BOOKING_CONFLICT`) using `existingStart < newEnd && existingEnd > newStart`.

### `PATCH /api/v1/bookings/:id/approve`
- **Access**: Admin or Delegated Faculty (`canApproveBookings: true`)
- **Response (`200`)**: Transitions `pending` -> `approved` inside a transaction after rechecking resource status and overlapping `approved`/`checked_in` bookings (`409` on conflict or invalid transition).

### `PATCH /api/v1/bookings/:id/reject`
- **Access**: Admin or Delegated Faculty (`canApproveBookings: true`)
- **Body**: `{ reason }`
- **Response (`200`)**: Transitions `pending` -> `rejected`.

### `PATCH /api/v1/bookings/:id/cancel`
- **Access**: Booking Owner or Admin
- **Body**: `{ reason? }`
- **Response (`200`)**: Transitions `pending` or `approved` -> `cancelled`.

---

## 6. QR Check-In & Check-Out (`/api/v1/qr`)

### `GET /api/v1/qr/bookings/:bookingId`
- **Access**: Booking Owner or Admin
- **Notes**: Generates a 32-byte cryptographically random token, stores only its SHA-256 hash (`qrTokenHash`) and expiry (`endTime`), and returns a QR data URL. Only allowed for `approved` bookings that have not ended.
- **Response (`200`)**: `{ bookingId, qrDataUrl, qrPayload: { bookingId, token }, expiresAt }`

### `POST /api/v1/qr/verify`
- **Access**: Booking Owner, Admin, or Delegated Faculty Approver
- **Body**: `{ bookingId, token }`
- **Notes**: Validates token hash (constant-time), expiry (`410 QR_EXPIRED`), check-in window (opens 15 minutes before `startTime`), and atomically marks `status: "checked_in"`, `qrUsedAt`, and `checkedInAt`. Replay attempts return `409 QR_ALREADY_USED`.

### `POST /api/v1/qr/checkout/:bookingId`
- **Access**: Booking Owner, Admin, or Delegated Faculty Approver
- **Response (`200`)**: Transitions `checked_in` -> `completed` and records `checkedOutAt`.

---

## 7. Maintenance (`/api/v1/maintenance`)

### `GET /api/v1/maintenance`
- **Access**: Authenticated
- **Query**: `page`, `limit`, `status` (`open|assigned|in_progress|resolved`), `priority` (`low|medium|high|critical`), `resourceId`

### `POST /api/v1/maintenance`
- **Access**: Authenticated
- **Body**: `multipart/form-data` or JSON: `{ resourceId, title, description, priority?, blocksResource?, image? }` (JPEG/PNG/WebP up to 5MB)
- **Notes**: If `blocksResource=true` or `priority="critical"`, sets resource `operationalStatus: "maintenance"`. Existing `approved` bookings are never silently cancelled; `affectedApprovedBookingsCount` is returned.

### `PATCH /api/v1/maintenance/:id`
- **Access**: Admin only
- **Body**: `{ status?, priority?, assignedTo?, blocksResource?, resolutionNotes? }`
- **Notes**: Restores resource `operationalStatus` to `"available"` only when no other unresolved blocking maintenance requests remain.

---

## 8. Notifications (`/api/v1/notifications`) & Socket.IO

### `GET /api/v1/notifications`
- **Access**: Authenticated
- **Query**: `page`, `limit`, `unreadOnly` (`true|false`)
- **Response (`200`)**: `{ notifications, unreadCount }` with `meta`.

### `PATCH /api/v1/notifications/:id/read`
- **Access**: Notification Recipient
- **Response (`200`)**: Marks notification read.

### `PATCH /api/v1/notifications/read-all`
- **Access**: Authenticated
- **Response (`200`)**: Marks all unread notifications for the current user as read.

### Socket.IO Events
- **Handshake Auth**: `auth: { token: "<accessToken>" }` (or `Authorization: Bearer <accessToken>`).
- **Rooms**: Joins `user:<userId>` and `role:<role>`.
- **Server -> Client**: `notification:new` emitted after MongoDB persistence.

---

## 9. Analytics (`/api/v1/analytics`)

### `GET /api/v1/analytics/overview`
- **Access**: Admin or Faculty
- **Query**: `days` (`1..365`, default `30`), `granularity` (`daily|weekly`, default `daily`)
- **Response (`200`)**: Real MongoDB aggregation metrics for `resources`, `maintenance`, `bookings` (including `cancellationRate` and `rejectionRate`), `topResources`, `utilization`, and `trends`.

