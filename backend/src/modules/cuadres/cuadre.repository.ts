import type { CashClosing, Expense } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import { isVisible, requireRole } from '../../shared/access.js';
import { dateBounds } from '../../shared/dates.js';
import { ensure } from '../../shared/errors.js';
import { CASH_DRAFT, CASH_READ, type AuthUser } from '../../shared/types.js';

export interface CashListQuery {
  limit?: number;
  offset?: number;
  from?: string;
  to?: string;
  status?: string;
  branch?: string;
}

export async function listCash(db: DbClient, user: AuthUser, query: CashListQuery = {}): Promise<CashClosing[]> {
  requireRole(user, CASH_READ);
  const offset = Math.max(Number(query.offset) || 0, 0);
  const seesAllBranches = user.role === 'superadmin';
  const branch = seesAllBranches
    ? query.branch || undefined
    : query.branch && user.branches.includes(query.branch) ? query.branch : undefined;
  const date = dateBounds(query.from, query.to);
  // Sin fechas solo viajan los 200 más nuevos. Con un rango (el mes del filtro) cabe el período.
  const ceiling = date ? 2000 : 300;
  const limit = Math.min(Math.max(Number(query.limit) || (date ? 2000 : 200), 1), ceiling);
  const status = seesAllBranches
    ? query.status || undefined
    : query.status && query.status !== CASH_DRAFT ? query.status : { not: CASH_DRAFT };
  const rows = await db.cashClosing.findMany({
    where: {
      ...(branch ? { branch } : seesAllBranches ? {} : { branch: { in: user.branches } }),
      ...(user.role === 'cajero' ? { cashier: user.id } : {}),
      ...(date ? { date } : {}),
      ...(status ? { status } : {}),
    },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: limit,
    skip: offset,
  });
  return rows.filter((row) => isVisible(user, row, 'cash'));
}

export async function listOwnDrafts(db: DbClient, user: AuthUser): Promise<CashClosing[]> {
  requireRole(user, CASH_READ);
  if (user.role === 'superadmin') {
    return db.cashClosing.findMany({
      where: { status: CASH_DRAFT },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
  }
  return db.cashClosing.findMany({
    where: {
      status: CASH_DRAFT,
      branch: { in: user.branches },
      OR: [
        { createdBy: user.id },
        { cashier: user.id },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });
}

export async function listExpenses(db: DbClient, user: AuthUser): Promise<Expense[]> {
  requireRole(user, CASH_READ);
  const rows = await db.expense.findMany({
    where: {
      branch: { in: user.branches },
      ...(user.role === 'cajero' ? { cashier: user.id } : {}),
    },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: 300,
  });
  return rows.filter((row) => isVisible(user, row, 'expenses'));
}

export async function getCashRecord(db: DbClient, user: AuthUser, id: string): Promise<CashClosing> {
  requireRole(user, CASH_READ);
  const row = await db.cashClosing.findUnique({ where: { id } });
  ensure(row, 'Registro no encontrado.', 404);
  ensure(isVisible(user, row, 'cash'), 'No tienes acceso a este registro.', 403, 'FORBIDDEN');
  return row;
}

export async function getCashDetail(db: DbClient, user: AuthUser, id: string) {
  const row = await getCashRecord(db, user, id);
  const peopleIds = [...new Set([row.cashier, row.reviewer, row.confirmedBy].filter((value): value is string => Boolean(value)))];
  const [corrections, fieldCorrections, people, segments] = await Promise.all([
    db.correctionRequest.findMany({ where: { cashId: id }, orderBy: { createdAt: 'desc' } }),
    db.cashFieldCorrection.findMany({ where: { cashId: id }, orderBy: { at: 'desc' } }),
    peopleIds.length
      ? db.user.findMany({ where: { id: { in: peopleIds } }, select: { id: true, name: true } })
      : Promise.resolve([]),
    db.cashSegment.findMany({ where: { cashId: id, status: { not: CASH_DRAFT } }, orderBy: [{ sequence: 'asc' }, { createdAt: 'asc' }] }),
  ]);
  return { row, corrections, fieldCorrections, people, segments };
}

export async function getExpenseRecord(db: DbClient, user: AuthUser, id: string): Promise<Expense> {
  requireRole(user, CASH_READ);
  const row = await db.expense.findUnique({ where: { id } });
  ensure(row, 'Registro no encontrado.', 404);
  ensure(isVisible(user, row, 'expenses'), 'No tienes acceso a este registro.', 403, 'FORBIDDEN');
  return row;
}
