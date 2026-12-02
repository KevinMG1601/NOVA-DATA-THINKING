import type { DbClient } from '../../config/database.js';
import { isVisible, requireRole } from '../../shared/access.js';
import { CASH_READ, CORRECTION_BLOCKING, type AuthUser } from '../../shared/types.js';

export interface PendingCorrectionSource {
  id: string;
  cashId: string;
  assigneeId: string;
  assigneeType: string;
  origin: string;
  requesterId: string;
  status: string;
  fields: unknown;
  cash: { branch: string; cashier: string; date: string; shift: string; status?: string; createdBy?: string | null };
}

export interface PendingCorrectionItem {
  id: string;
  cash_id: string;
  branch: string;
  date: string;
  shift: string;
  status: string;
  fields: string[];
  origin: string;
  assignee_type: string;
}

function asFields(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

export function correctionNeedsAction(user: AuthUser, row: PendingCorrectionSource): boolean {
  if (!isVisible(user, row.cash, 'cash')) return false;
  const open = row.status === 'Abierta' || row.status === 'Leída';
  const answered = row.status === 'Respondida';
  if (user.role === 'cajero') return open && row.assigneeType === 'cashier' && row.assigneeId === user.id;
  if (user.role === 'administrador') return open && row.assigneeType === 'admin' && row.assigneeId === user.id;
  if (user.role === 'tesoreria') return answered && row.origin === 'treasury';
  if (user.role === 'superadmin') return open || answered;
  return false;
}

export function toPendingCorrectionItem(row: PendingCorrectionSource): PendingCorrectionItem {
  return {
    id: row.id,
    cash_id: row.cashId,
    branch: row.cash.branch,
    date: row.cash.date,
    shift: row.cash.shift,
    status: row.status,
    fields: asFields(row.fields),
    origin: row.origin,
    assignee_type: row.assigneeType,
  };
}

export async function listPendingCorrections(db: DbClient, user: AuthUser): Promise<PendingCorrectionItem[]> {
  requireRole(user, CASH_READ);
  if (!['cajero', 'administrador', 'tesoreria', 'superadmin'].includes(user.role)) return [];
  const rows = await db.correctionRequest.findMany({
    where: { status: { in: [...CORRECTION_BLOCKING] } },
    orderBy: { createdAt: 'desc' },
    take: 40,
    include: {
      cash: { select: { branch: true, cashier: true, date: true, shift: true, status: true, createdBy: true } },
    },
  }) as PendingCorrectionSource[];
  return rows.filter((row) => correctionNeedsAction(user, row)).slice(0, 8).map(toPendingCorrectionItem);
}
