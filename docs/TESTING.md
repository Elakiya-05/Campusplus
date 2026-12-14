# CampusPulse Testing Report

## Test Commands

```bash
# Backend integration tests (uses MongoMemoryReplSet for real MongoDB transactions)
cd server
npm test

# Frontend unit/component tests (Vitest + React Testing Library + jsdom)
cd client
npm test

# Frontend production build verification
cd client
npm run build
```

---

## Actual Observed Results

### 1. Backend Integration Suite (`server/`)
- **Command**: `cd server && npm test`
- **Result**: **7 test files passed, 24 / 24 tests passed** (`0` failed, `0` skipped, duration `8.86s`).
  - `tests/integration/auth.test.js` — **9 / 9 passed** (health/404, student-only registration, duplicate email `409`, validation `400`, login, refresh rotation & reuse detection, logout, `/me` profile & password change, admin-only RBAC)
  - `tests/integration/resources.test.js` — **2 / 2 passed** (admin-only CRUD, soft deactivation, search/filters/pagination, availability slots)
  - `tests/integration/bookings.test.js` — **5 / 5 passed** (date validation, maintenance/deactivated `409`, overlap `409`, ownership/RBAC, approval/rejection/cancellation, approval conflict recheck, 5-way `Promise.all` concurrency test)
  - `tests/integration/qr.test.js` — **2 / 2 passed** (approved-only QR generation, SHA-256 hash storage, tampered token `401`, ownership `403`, time-window `409`, expiry `410`, replay `409`, checkout `completed`)
  - `tests/integration/maintenance.test.js` — **2 / 2 passed** (blocking maintenance, preserved approved bookings, multi-report resolution availability check, MIME validation & PNG upload)
  - `tests/integration/notifications_analytics.test.js` — **3 / 3 passed** (persistent notifications, ownership, duplicate-safe reminders, JWT Socket.IO rooms, MongoDB aggregation analytics)
  - `tests/integration/seed.test.js` — **1 / 1 passed** (idempotent development seeder verification)

### 2. Frontend Test Suite (`client/`)
- **Command**: `cd client && npm test`
- **Result**: **1 test file passed, 9 / 9 tests passed** (`0` failed, `0` skipped, duration `11.63s`).
  - `src/test/app.test.jsx` — **9 / 9 passed** (protected route redirect & login, student-only registration, role-based navigation, resource filtering, booking `409` conflict alert, QR verification feedback, maintenance form submission, notification mark-read, analytics rendering)

### 3. Frontend Production Build (`client/`)
- **Command**: `cd client && npm run build`
- **Result**: Passed in `7.14s` with **zero chunk-size warnings** (`index`: `128.34 kB`, `react-vendor`: `180.40 kB`, `qr`: `334.79 kB`, `charts`: `425.01 kB`, lazy route chunks `0.68 kB – 12.13 kB`).
