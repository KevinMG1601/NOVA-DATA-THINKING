import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler } from './middleware/error-handler.js';
import { requestId } from './middleware/request-id.js';
import { health } from './modules/auth/auth.service.js';
import { apiRouter, publicRouter } from './modules/routes.js';
import { AppError } from './shared/errors.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(requestId);
  app.use((req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      logger.info({
        requestId: req.requestId,
        route: req.originalUrl.split('?')[0],
        method: req.method,
        status: res.statusCode,
        ms: Date.now() - started,
      }, 'request');
    });
    next();
  });
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      allowedHeaders: ['Authorization', 'Content-Type'],
      exposedHeaders: ['Content-Disposition'],
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 86400,
    }),
  );
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: env.demo ? 1000 : 2000,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) =>
        req.path === '/healthz'
        || req.path === '/api/v1/health'
        || (req.method === 'GET' && req.path === '/api/config'),
      validate: { xForwardedForHeader: false },
    }),
  );
  app.use(express.json({ limit: '12mb' }));
  app.use((req, _res, next) => {
    if (env.demo) {
      const host = (req.hostname || '').replace(/^\[|\]$/g, '');
      if (!env.demoAllowedHosts.includes(host)) {
        next(new AppError('La demo solo permite acceso local.', 403, 'FORBIDDEN'));
        return;
      }
    }
    if (req.method === 'POST' && req.path.startsWith('/api/') && !req.is('application/json')) {
      next(new AppError('Se requiere JSON.', 415, 'UNSUPPORTED_MEDIA'));
      return;
    }
    next();
  });

  app.get('/healthz', async (_req, res) => {
    res.json(await health());
  });
  app.get('/api/v1/health', async (_req, res) => {
    res.json(await health());
  });
  app.use('/api', publicRouter);
  app.use('/api', apiRouter);
  app.use(errorHandler);
  return app;
}
