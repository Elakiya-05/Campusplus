# CampusPulse Deployment Guide

> **Note**: This document provides the production deployment checklist and configuration. No live deployment has been executed yet.

## 1. Database — MongoDB Atlas
1. Create a MongoDB Atlas M0/dedicated cluster (Replica Set is enabled by default, required for multi-document transactions).
2. Create a database user with `readWrite` permissions on the `campuspulse` database.
3. Configure Network Access allowlist (or Render's outbound IPs / `0.0.0.0/0` with strong credentials).
4. Copy the `mongodb+srv://...` connection string.

## 2. Image Storage — Cloudinary
1. Create a Cloudinary account and obtain `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
2. Set `STORAGE_PROVIDER=cloudinary` in the backend environment.

## 3. Backend — Render (`server/`)
- **Blueprint**: [`render.yaml`](../render.yaml)
- **Root Directory**: `server`
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- **Health Check Path**: `/api/v1/health`

### Backend Production Environment Variables Checklist
- `NODE_ENV=production`
- `PORT=5000`
- `MONGODB_URI=<atlas-connection-string>`
- `JWT_ACCESS_SECRET=<random-32+-char-secret>`
- `JWT_REFRESH_SECRET=<different-random-32+-char-secret>`
- `JWT_ACCESS_EXPIRES_IN=15m`
- `JWT_REFRESH_EXPIRES_IN=7d`
- `CLIENT_URL=https://<your-vercel-domain>.vercel.app`
- `BCRYPT_SALT_ROUNDS=12`
- `STORAGE_PROVIDER=cloudinary`
- `CLOUDINARY_CLOUD_NAME=<cloud-name>`
- `CLOUDINARY_API_KEY=<api-key>`
- `CLOUDINARY_API_SECRET=<api-secret>`

## 4. Frontend — Vercel (`client/`)
- **SPA Rewrite Config**: [`client/vercel.json`](../client/vercel.json)
- **Root Directory**: `client`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`

### Frontend Production Environment Variables Checklist
- `VITE_API_URL=https://<your-render-service>.onrender.com/api/v1`
- `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`

## 5. CORS & Cookie Verification
- `CLIENT_URL` on Render must match the exact Vercel origin (including `https://`, no trailing slash).
- In production (`NODE_ENV=production`), `cp_refresh_token` is set with `httpOnly: true`, `secure: true`, and `sameSite: 'none'` so cross-origin Vercel ↔ Render refresh requests succeed over HTTPS.
- `app.set('trust proxy', 1)` is enabled in `server/src/app.js` for Render's reverse proxy.

## 6. Post-Deploy Verification & Troubleshooting
1. Visit `https://<render-url>/api/v1/health` and confirm HTTP `200` with `"status": "ok"`.
2. **403 CORS Error**: Verify `CLIENT_URL` matches the browser's `Origin` header exactly.
3. **401 on Refresh**: Confirm both frontend and backend use HTTPS and `withCredentials: true` is active.
4. **Transaction Error**: Ensure `MONGODB_URI` points to a Replica Set (MongoDB Atlas), not a standalone `mongod` node.
