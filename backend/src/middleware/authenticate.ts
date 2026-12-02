import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { verifyFirebaseToken } from '../config/firebase.js';
import { prisma } from '../config/database.js';
import { findUserById } from '../modules/users/user.repository.js';
import { AppError, ensure } from '../shared/errors.js';
import { consumeDemoSession } from '../modules/auth/demo-sessions.js';

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.header('authorization') ?? '';
    ensure(header.startsWith('Bearer '), 'Inicia sesión para continuar.', 401, 'UNAUTHENTICATED');
    const token = header.slice(7);
    let uid: string;
    if (env.demo) {
      uid = consumeDemoSession(token);
    } else {
      try {
        uid = await verifyFirebaseToken(token);
      } catch {
        throw new AppError('La sesión no es válida. Vuelve a ingresar.', 401, 'UNAUTHENTICATED');
      }
    }
    const user = await findUserById(prisma, uid);
    ensure(user?.active, 'Tu usuario no tiene acceso asignado.', 403, 'FORBIDDEN');
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function currentUser(req: Request) {
  ensure(req.user, 'Inicia sesión para continuar.', 401, 'UNAUTHENTICATED');
  return req.user;
}
