import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      'FIREBASE_PRIVATE_KEY',
      'DATABASE_URL',
    ],
    remove: true,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});
