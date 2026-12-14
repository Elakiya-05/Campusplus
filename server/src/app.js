import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { corsOptions } from './config/cors.js';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import apiV1Routes from './routes/index.js';

const app = express();

// Trust first reverse proxy (Render / Nginx) for accurate req.ip and rate limiting
app.set('trust proxy', 1);

// Security & parsing middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

if (env.STORAGE_PROVIDER === 'local') {
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));
}

// Versioned API routes
app.use('/api/v1', apiV1Routes);

// 404 & centralized error handler
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
