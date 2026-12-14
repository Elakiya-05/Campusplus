# CampusPulse

**Every Resource. One Smart Campus.**

Find a lab, book it, check in with a QR code, and see how the campus actually uses its space, all in one place.

CampusPulse is a full-stack MERN platform for colleges. Students and faculty discover and reserve laboratories, seminar halls, classrooms, computers and shared equipment. Administrators manage those resources, approve bookings, track maintenance, and watch live utilization analytics.

Find it. Book it. Use it.

Double bookings are rejected by the database itself, not by a UI check, and refresh tokens never leave an `HttpOnly` cookie.

---

## Why CampusPulse

Shared labs, seminar halls and expensive equipment are often run from spreadsheets and email threads. That leads to double bookings, guesswork about what is free, damage nobody recorded, and no idea which rooms are actually used. CampusPulse puts resource discovery, conflict-free reservations, QR check-in, maintenance tracking and analytics behind one sign-in.

---

## Who uses it

CampusPulse has three roles, and each one sees its own dashboard.

| Role | What they can do |
| --- | --- |
| Student | Register, browse and book resources, check in and out with QR codes, report maintenance issues, and receive notifications. |
| Faculty | Everything a student can do, plus the analytics dashboard. A faculty member granted `canApproveBookings` also approves and rejects booking requests. |
| Admin | Manage resources and users, change roles and access, approve bookings, resolve maintenance, and view analytics. |

Public registration creates student accounts only. Faculty and admin access is granted by an administrator.

---

## Features

### Resource Explorer

Search every resource on campus by name, code, description, building or feature, and filter by category, status and capacity. Each resource page shows its location, features and the slots already taken on any date you pick, so you can see availability before you request a booking.

### Conflict-free booking

Bookings are created inside a MongoDB multi-document transaction. Each request first claims the resource with an atomic `lockVersion` increment, so two people racing for the same slot are serialized, and the second one gets `409 BOOKING_CONFLICT` instead of a double booking.

- Overlap checks cover pending, approved and checked-in bookings.
- Resources under maintenance or deactivated return `409 RESOURCE_UNAVAILABLE`.
- Bookings follow strict state transitions: pending, approved or rejected, checked in, checked out, or cancelled.

### QR check-in and check-out

Every approved booking gets a QR code. Scan it from the **QR Check-In** page with your camera to start your slot, and check out when you leave.

- Tokens are generated with `crypto.randomBytes`, and only their SHA-256 hash is stored.
- Check-in opens 15 minutes before the booking starts and closes when it ends.
- Check-in and check-out are atomic and one-time, so a code cannot be reused.

### Approvals

Admins and approved faculty review pending requests in one queue, with a reason recorded for every rejection. The requester is notified either way.

### Maintenance

Anyone can report a problem with a resource and attach a photo (JPEG, PNG or WebP, up to 5 MB). Admins assign, prioritize and resolve issues. A blocking issue takes the resource out of new bookings while preserving bookings that were already approved, and availability returns when the issue is resolved.

Photos are stored on local disk in development and on Cloudinary in production, behind one storage adapter.

### Notifications

Notifications are stored in MongoDB and also pushed live over Socket.IO, to a private room per user that is authenticated with the user's JWT. A reminder goes out before each approved booking starts. Reminders are claimed atomically, so concurrent sweeps never send duplicates.

### Analytics

The analytics dashboard runs real MongoDB aggregation pipelines, not sample data:

- Resource utilization
- Booking trends over time
- Cancellation and rejection rates
- Most-booked resources

### Accounts and sessions

- Passwords are hashed with bcrypt.
- Short-lived JWT access tokens are kept in memory, and refresh tokens live in a rotating `HttpOnly` cookie.
- Refresh tokens are stored only as SHA-256 hashes. Rotation is an atomic compare-and-swap, so concurrent refreshes produce exactly one winner, and reusing an old token revokes the session.
- Logging out or changing your password revokes the refresh session at once; the current access token simply expires (15 minutes by default). Deactivating an account blocks every request immediately.
- Tabs share one refresh at a time through the Web Locks API, and a temporary failure such as a rate limit shows a retry screen instead of logging you out.
- Login, registration, refresh and logout each have their own rate limit, with a `Retry-After` header.

---

## How CampusPulse works

**Discover**
Browse the Resource Explorer, filter to what you need, and check the slots for your date.

**Book**
Request a slot. The transaction either reserves it or tells you exactly why it cannot.

**Use**
Once approved, check in with your QR code within the window, and check out when you are done.

**Improve**
Admins see what is used, what sits idle and what keeps breaking, and plan from real numbers.

```mermaid
flowchart LR
  Client["React + Vite SPA (Vercel)"] -->|REST /api/v1/* + cookies| API["Express + Socket.IO API (Render)"]
  Client -->|JWT WebSocket| API
  API -->|MVC + service layer| DB[("MongoDB Atlas (replica set)")]
  API -->|Storage adapter| Storage["Local disk / Cloudinary"]
```

### How a booking avoids conflicts

```mermaid
sequenceDiagram
  participant U as User
  participant API as Booking service
  participant DB as MongoDB transaction

  U->>API: POST /api/v1/bookings
  API->>DB: Start session and transaction
  API->>DB: Resource.findOneAndUpdate($inc lockVersion)
  alt Resource under maintenance or deactivated
    API-->>U: 409 RESOURCE_UNAVAILABLE
  else Overlapping pending/approved/checked_in booking exists
    API-->>U: 409 BOOKING_CONFLICT
  else Slot is free
    API->>DB: Create booking and commit
    API-->>U: 201 Created
  end
```

---

## Install and set up

### 1. Get the requirements

- Node.js 18 or newer (developed on Node.js 22)
- A MongoDB Atlas cluster. Transactions need a replica set, and every Atlas cluster is one.
- Optionally, a Cloudinary account for maintenance photos in production

### 2. Start the backend

```bash
cd server
cp .env.example .env
# Edit server/.env: your MongoDB Atlas URI (database: campuspulse) and two long, random JWT secrets
npm install
npm run dev
```

The API runs at `http://localhost:5000`. Check it with `GET http://localhost:5000/api/v1/health`.

### 3. Start the frontend

In a new terminal:

```bash
cd client
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`.

### 4. Add sample data (optional)

```bash
cd server
npm run seed          # add sample users, resources and bookings
npm run seed:reset    # wipe and re-seed
```

The seeder reads its accounts and password from the `SEED_*` variables in `server/.env`, and refuses to run when `NODE_ENV=production`.

See [`docs/SETUP.md`](docs/SETUP.md) for the full walkthrough, including MongoDB Atlas setup and how to URL-encode special characters in your database password.

---

## Scripts

| Where | Command | What it does |
| --- | --- | --- |
| `server` | `npm run dev` | Start the API and restart it when files change |
| `server` | `npm start` | Start the API for production |
| `server` | `npm test` | Run the backend integration tests on an in-memory MongoDB replica set |
| `server` | `npm run seed` | Add sample data |
| `server` | `npm run seed:reset` | Clear and re-add sample data |
| `client` | `npm run dev` | Start the Vite dev server |
| `client` | `npm run build` | Build the production bundle |
| `client` | `npm run preview` | Serve the production build locally |
| `client` | `npm test` | Run the frontend component and unit tests |

---

## Configuration

### Backend (`server/.env`)

| Variable | Description |
| --- | --- |
| `NODE_ENV` | `development`, `test` or `production`. Production turns on `Secure` and `SameSite=None` cookies and hides internal error details. |
| `PORT` | API port. Default `5000`. |
| `MONGODB_URI` | MongoDB Atlas connection string. Required. |
| `JWT_ACCESS_SECRET` | Secret for access tokens. Required, at least 16 characters; use a long random string. |
| `JWT_REFRESH_SECRET` | Secret for refresh tokens. Required, at least 16 characters, and different from the access secret. |
| `JWT_ACCESS_EXPIRES_IN` | Access token lifetime. Default `15m`. |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token lifetime. Default `7d`. |
| `CLIENT_URL` | The frontend's exact origin, or several separated by commas. Every other origin is refused by CORS. |
| `BCRYPT_SALT_ROUNDS` | Password hashing cost, 4 to 14. Default `12`. |
| `STORAGE_PROVIDER` | `local` or `cloudinary`, for maintenance photos. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloudinary credentials, when `STORAGE_PROVIDER=cloudinary`. |
| `SEED_DEFAULT_PASSWORD`, `SEED_ADMIN_EMAIL`, `SEED_FACULTY_EMAIL`, `SEED_STUDENT1_EMAIL`, `SEED_STUDENT2_EMAIL` | Accounts created by the development seeder. Never used in production. |

### Frontend (`client/.env`)

| Variable | Description |
| --- | --- |
| `VITE_API_URL` | API base URL, for example `https://api.example.com/api/v1`. Default `http://localhost:5000/api/v1`. |
| `VITE_SOCKET_URL` | Socket.IO server URL. Default `http://localhost:5000`. |

Vite bakes these values in at build time, so set them before running `npm run build`.

Templates: [`server/.env.example`](server/.env.example) and [`client/.env.example`](client/.env.example). Never commit `.env` files or real credentials.

---

## Testing

```bash
# Backend integration tests (MongoDB Memory Server replica set; never touches Atlas)
cd server
npm test

# Frontend tests and production build
cd client
npm test
npm run build
```

The suites cover authentication and refresh-token rotation under concurrency, including refreshes racing logout and password changes. They also cover booking conflicts, QR check-in, maintenance, notifications, analytics, the seeder, session restore and form accessibility. See [`docs/TESTING.md`](docs/TESTING.md) for coverage details.

---

## Deployment

| Part | Host | Config |
| --- | --- | --- |
| Frontend | Vercel | [`client/vercel.json`](client/vercel.json) |
| Backend | Render | [`render.yaml`](render.yaml) |
| Database | MongoDB Atlas | |

Before going live:

1. On Render, set `MONGODB_URI`, both JWT secrets and `CLIENT_URL` (the frontend's exact address).
2. Build the frontend with `VITE_API_URL` and `VITE_SOCKET_URL` pointing at the deployed API.
3. Serve the frontend and API from the same site, for example `app.yourcollege.edu` and `api.yourcollege.edu`. Browsers that block third-party cookies, such as Safari, otherwise drop the session cookie and sign users out on every reload.

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for the step-by-step checklist.

**Live demo:** not yet deployed.

---

## FAQ and troubleshooting

| Issue | What to do |
| --- | --- |
| "Unable to reach the CampusPulse API server" | The backend is not running or `VITE_API_URL` points at the wrong address. Start `server` with `npm run dev` and check `GET /api/v1/health`. |
| The browser console shows a CORS error | `CLIENT_URL` in `server/.env` must match the frontend's origin exactly, including the protocol and port. |
| The backend exits with "Invalid environment configuration" | A required variable is missing or too short. The message names the variable; compare your `.env` with `server/.env.example`. |
| MongoDB authentication fails although the password is right | Special characters in the password must be URL-encoded in `MONGODB_URI`. See [`docs/SETUP.md`](docs/SETUP.md). |
| "Couldn't restore your session" appears after a reload | The session check hit a temporary problem, such as a rate limit or the server being unreachable. Choose **Try again**; you have not been logged out. |
| I get signed out on every reload in production | The frontend and API are on different sites, so the browser blocks the session cookie. Serve both from the same domain. |
| My QR code will not check me in | Check-in opens 15 minutes before the booking starts and closes when it ends, and the booking must be approved. |
| I cannot find the Approvals page as faculty | Approvals need the `canApproveBookings` permission. Ask an admin to grant it in **User Management**. |
| My booking request returns a conflict | Someone already holds an overlapping slot, or the resource is under maintenance. Pick another time from the availability view. |
| `npm run seed` refuses to run | The seeder is disabled when `NODE_ENV=production`, by design. |
| Maintenance photos vanish after a redeploy | Local disk on hosts like Render is not permanent. Set `STORAGE_PROVIDER=cloudinary` and the Cloudinary variables. |

---

## Tech stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 18, Vite, Tailwind CSS, React Router, Axios, Socket.IO client, Recharts, `html5-qrcode`, Lucide React, Zod |
| Backend | Node.js, Express, Mongoose, Socket.IO, Zod, JWT, bcrypt, Helmet, `express-rate-limit`, Multer, `qrcode`, Cloudinary |
| Database | MongoDB Atlas (replica set) |
| Testing | Vitest, Supertest, `mongodb-memory-server`, React Testing Library, jsdom |

---

## Screenshots

Screenshots go in [`docs/screenshots/`](docs/screenshots/). None have been captured yet.

---

## Documentation

| Document | What it covers |
| --- | --- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System overview, data models and key engineering decisions |
| [`docs/API.md`](docs/API.md) | REST endpoints, request and response shapes, error codes |
| [`docs/SETUP.md`](docs/SETUP.md) | Local setup, MongoDB Atlas and seeding |
| [`docs/TESTING.md`](docs/TESTING.md) | Test suites and coverage |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Deployment checklist |
| [`docs/CODE0_LOG.md`](docs/CODE0_LOG.md) | Development log |

---

## Contributors

- **Elakiya**: full-stack MERN developer (Frigga Cloud Labs assessment)
