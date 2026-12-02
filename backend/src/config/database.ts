import { PrismaClient } from '@prisma/client';
import { logger } from './logger.js';

export const prisma = new PrismaClient({
  log: [
    { emit: 'event', level: 'error' },
    { emit: 'event', level: 'warn' },
  ],
});

prisma.$on('error', (event) => {
  logger.error({ message: event.message }, 'prisma_error');
});

prisma.$on('warn', (event) => {
  logger.warn({ message: event.message }, 'prisma_warn');
});

export type DbClient = PrismaClient | Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];
