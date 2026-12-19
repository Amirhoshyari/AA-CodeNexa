
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';

import { env } from './config/env.js';
import { pool } from './config/database.js';

import { createCsrfProtection } from './middleware/csrf.middleware.js';

import healthRouter from './modules/health/health.routes.js';
import authRouter from './modules/auth/auth.routes.js';
import authPrivateRouter from './modules/auth/auth.private.routes.js';
import servicesRouter from './modules/services/services.routes.js';
import portfolioRouter from './modules/portfolio/portfolio.routes.js';
import projectRequestsRouter from './modules/project-requests/project-requests.routes.js';
import consultationsRouter from './modules/consultations/consultations.routes.js';
import contactRouter from './modules/contact/contact.routes.js';
import adminRouter from './modules/admin/admin.routes.js';
import portfolioAdminRouter from './modules/admin/portfolio.admin.routes.js';
import settingsAdminRouter from './modules/admin/settings.admin.routes.js';

import {
  notFoundHandler,
  errorHandler,
} from './middleware/error-handler.js';

const app = express();

const PORT = env.PORT;
const NODE_ENV = env.NODE_ENV;
const allowedOrigins = env.CORS_ORIGINS;

app.disable('x-powered-by');

// Security headers.
// HSTS is enabled only in production.
app.use(helmet({
  strictTransportSecurity: NODE_ENV === 'production'
    ? {
        maxAge: 31536000,
        includeSubDomains: false,
      }
    : false,
}));

// CSRF protection.
app.use('/api', createCsrfProtection(allowedOrigins));

// CORS configuration.
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error('Origin not allowed by CORS.'));
  },
  credentials: true,
}));

// Request parsing.
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());

// Global API rate limit.
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'طھط¹ط¯ط§ط¯ ط¯ط±ط®ظˆط§ط³طھâ€Œظ‡ط§ ط¨غŒط´ ط§ط² ط­ط¯ ظ…ط¬ط§ط² ط§ط³طھ.',
  },
}));

// Public routes.
app.use('/api/v1/health', healthRouter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/auth', authPrivateRouter);

app.use('/api/v1/services', servicesRouter);
app.use('/api/v1/portfolio', portfolioRouter);
app.use('/api/v1/project-requests', projectRequestsRouter);
app.use('/api/v1/consultations', consultationsRouter);
app.use('/api/v1/contact', contactRouter);

// Administrative routes.
app.use('/api/v1/admin/portfolio', portfolioAdminRouter);
app.use('/api/v1/admin/settings', settingsAdminRouter);
app.use('/api/v1/admin', adminRouter);

// Not found handler.
app.use(notFoundHandler);

// Invalid JSON handler.
app.use((error, req, res, next) => {
  if (
    error instanceof SyntaxError &&
    error.status === 400 &&
    'body' in error
  ) {
    return res.status(400).json({
      success: false,
      message: 'ط³ط§ط®طھط§ط± JSON ط¯ط±ط®ظˆط§ط³طھ ظ…ط¹طھط¨ط± ظ†غŒط³طھ.',
    });
  }

  return next(error);
});

// Global error handler.
app.use(errorHandler);

const server = app.listen(PORT, () => {
  console.log(
    `CodeNexa API listening on port ${PORT} (${NODE_ENV})`,
  );
});

let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) return;

  isShuttingDown = true;

  console.log(`Received ${signal}. Shutting down CodeNexa API...`);

  const forceShutdown = setTimeout(() => {
    console.error('Graceful shutdown timed out.');
    process.exit(1);
  }, 10000);

  forceShutdown.unref();

  server.close(async (serverError) => {
    try {
      if (serverError) {
        throw serverError;
      }

      await pool.end();

      clearTimeout(forceShutdown);

      console.log('Database connections closed.');
      process.exit(0);
    } catch (error) {
      clearTimeout(forceShutdown);

      console.error('Shutdown error:', error.message);
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
