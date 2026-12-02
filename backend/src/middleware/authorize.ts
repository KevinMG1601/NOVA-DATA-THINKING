import type { NextFunction, Request, Response } from 'express';
import { currentUser } from './authenticate.js';
import { requireRole } from '../shared/access.js';
import type { Role } from '../shared/types.js';

export function authorize(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      requireRole(currentUser(req), roles);
      next();
    } catch (error) {
      next(error);
    }
  };
}
