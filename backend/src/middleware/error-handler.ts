import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { AppError } from '../shared/errors.js';

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof AppError) {
    res.status(error.status).json({ error: error.message, code: error.code });
    return;
  }
  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => {
      const unrecognized = 'keys' in issue && Array.isArray((issue as { keys?: string[] }).keys)
        ? (issue as { keys: string[] }).keys
        : [];
      const path = issue.path.length
        ? issue.path.join('.')
        : unrecognized.length
          ? unrecognized.join(', ')
          : '(root)';
      return { path, message: issue.message };
    });
    const hint = details[0] ? `${details[0].path}: ${details[0].message}` : '';
    res.status(400).json({
      error: hint ? `Los datos enviados no son válidos (${hint})` : 'Los datos enviados no son válidos',
      code: 'VALIDATION_ERROR',
      details,
    });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    logger.warn({ requestId: req.requestId, route: req.originalUrl, target: error.meta?.target }, 'unique_conflict');
    res.status(409).json({
      error: 'Ya existe un registro igual (misma sede, fecha y cajero). Recarga la página: puede que ya se haya guardado.',
      code: 'CONFLICT',
    });
    return;
  }
  if (error instanceof TypeError || error instanceof SyntaxError) {
    logger.error({ err: error, requestId: req.requestId, route: req.originalUrl }, 'bad_request_error');
    res.status(400).json({ error: 'Datos inválidos. Revisa los campos enviados.', code: 'BAD_REQUEST' });
    return;
  }
  logger.error({ err: error, requestId: req.requestId, route: req.originalUrl }, 'unhandled_error');
  res.status(500).json({ error: 'No se pudo completar la operación.', code: 'INTERNAL_ERROR' });
}
