
import 'dotenv/config';

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';

import { pool } from './config/database.js';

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

import {
  notFoundHandler,
  errorHandler,
} from './middleware/error-handler.js';

const app = express();

const PORT = Number(process.env.PORT || 3000);
const NODE_ENV = process.env.NODE_ENV || 'development';

app.disable('x-powered-by');

app.use(helmet());

const allowedOrigins = (
  process.env.CORS_ORIGINS ||
  'http://127.0.0.1:5500,http://localhost:5500'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error('Origin not allowed by CORS.'));
  },
  credentials: true,
}));

app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'تعداد درخواست‌ها بیش از حد مجاز است.',
  },
}));

app.use('/api/v1/health', healthRouter);

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/auth', authPrivateRouter);

app.use('/api/v1/services', servicesRouter);
app.use('/api/v1/portfolio', portfolioRouter);
app.use('/api/v1/project-requests', projectRequestsRouter);
app.use('/api/v1/consultations', consultationsRouter);
app.use('/api/v1/contact', contactRouter);

app.use('/api/v1/admin/portfolio', portfolioAdminRouter);
app.use('/api/v1/admin', adminRouter);

app.use(notFoundHandler);

app.use((error, req, res, next) => {
  if (
    error instanceof SyntaxError &&
    error.status === 400 &&
    'body' in error
  ) {
    return res.status(400).json({
      success: false,
      message: 'ساختار JSON درخواست معتبر نیست.',
    });
  }

  return next(error);
});

app.use(errorHandler);

const server = app.listen(PORT, () => {
  console.log(
    `CodeNexa API running at http://localhost:${PORT} (${NODE_ENV})`,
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
