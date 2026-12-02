import type { Loss } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import { isVisible, requireRole } from '../../shared/access.js';
import { ensure } from '../../shared/errors.js';
import { LOSS_READ, type AuthUser } from '../../shared/types.js';

export async function listLosses(db: DbClient, user: AuthUser): Promise<Loss[]> {
  requireRole(user, LOSS_READ);
  const rows = await db.loss.findMany({
    where: { branch: { in: user.branches } },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  });
  return rows.filter((row) => isVisible(user, row, 'losses'));
}

export async function getLossRecord(db: DbClient, user: AuthUser, id: string): Promise<Loss> {
  requireRole(user, LOSS_READ);
  const row = await db.loss.findUnique({ where: { id } });
  ensure(row, 'Registro no encontrado.', 404);
  ensure(isVisible(user, row, 'losses'), 'No tienes acceso a este registro.', 403, 'FORBIDDEN');
  return row;
}
