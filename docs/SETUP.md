# Local Setup, MongoDB Atlas & Seeding Guide

## Prerequisites
- Node.js 20+ (verified on `v22.17.0`)
- npm 10+
- A MongoDB Atlas account (free M0 cluster supports Replica Set transactions)

---

## 1. MongoDB Atlas Setup (Step-by-Step)

1. Open [https://cloud.mongodb.com](https://cloud.mongodb.com) and sign in.
2. Create an **M0** free cluster (Replica Set is enabled by default, which is required for CampusPulse booking transactions).
3. Go to **Database Access** → **Add New Database User**, choose **Password** authentication, and create a username and strong password.
4. Under **Database User Privileges**, grant only the necessary permissions (e.g. `readWrite` on the `campuspulse` database, or `readWriteAnyDatabase` for development).
5. Go to **Network Access** → **Add IP Address** → click **Add Current IP Address** (so your local machine can reach Atlas).
6. Go to **Database** → **Connect** → **Drivers**.
7. Select **Node.js**.
8. Copy the `mongodb+srv://...` connection string.
9. Replace `<username>`, `<password>`, and `<cluster>` placeholders with your actual values.
10. Ensure the database name is `campuspulse` (e.g. `...mongodb.net/campuspulse?retryWrites=true&w=majority`).

### URL-Encoding Special Characters in Passwords
If your database password contains special characters (`@`, `:`, `/`, `?`, `#`, `%`, `&`, `+`, `$`), they **must** be percent-encoded in `MONGODB_URI`:
- `@` → `%40`
- `#` → `%23`
- `$` → `%24`
- `&` → `%26`
- `+` → `%2B`
- `/` → `%2F`
- `:` → `%3A`
- `?` → `%3F`

You can generate the encoded password locally without exposing it:
```powershell
node -e "console.log(encodeURIComponent('your-password-here'))"
```

---

## 2. Backend Setup (`http://localhost:5000`)

```bash
cd server
cp .env.example .env
npm install
```

Edit `server/.env` with your real Atlas `MONGODB_URI` and strong random secrets for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (minimum 16 characters; 32+ recommended).

Start the backend in development mode:
```bash
npm run dev
```

Verify database readiness via the health endpoint:
- URL: `GET http://localhost:5000/api/v1/health`
- Expected HTTP `200`: `{"success":true,"message":"CampusPulse API is healthy","data":{"status":"ok",...}}`

---

## 3. Database Seeding (Development Only)

The seeder (`server/src/seed/seed.js`) is strictly disabled when `NODE_ENV=production` and reads credentials from environment variables.

In `server/.env`, set:
```env
SEED_DEFAULT_PASSWORD=YourDevSeedPassword123
```

Run the idempotent seeder:
```bash
cd server
npm run seed
```

To wipe and re-seed development collections:
```bash
cd server
npm run seed:reset
```

Default seeded accounts (emails configurable via `SEED_*_EMAIL`):
- Admin: `admin@campuspulse.edu`
- Faculty (with approval permission): `faculty@campuspulse.edu`
- Students: `aarav@campuspulse.edu`, `maya@campuspulse.edu`

---

## 4. Frontend Setup (`http://localhost:5173`)

```bash
cd client
cp .env.example .env
npm install
npm run dev
```

Verify `client/.env` contains:
```env
VITE_API_URL=http://localhost:5000/api/v1
VITE_SOCKET_URL=http://localhost:5000
```

Open `http://localhost:5173`.

---

## 5. Common MongoDB Connection Errors & Solutions

| Error | Cause | Solution |
| :--- | :--- | :--- |
| `querySrv EBADNAME _mongodb._tcp.<cluster>.mongodb.net` | Placeholder `<cluster>` is still in `MONGODB_URI`, or DNS cannot resolve the SRV record | Replace `MONGODB_URI` in `server/.env` with your real Atlas `mongodb+srv://...` string |
| `MongoServerError: bad auth : Authentication failed` | Wrong username/password or unencoded special characters in password | Verify DB user in Atlas **Database Access** and URL-encode special characters in the password |
| `MongoServerSelectionError: Could not connect to any servers` | Current IP address is not allowlisted in Atlas, or firewall blocks port `27017` | Add your current IP in Atlas **Network Access** |
| `Transaction numbers are only allowed on a replica set member` | Connected to a standalone local `mongod` instead of a Replica Set | Use MongoDB Atlas (M0+ is a Replica Set by default) or start local `mongod` with `--replSet` |
