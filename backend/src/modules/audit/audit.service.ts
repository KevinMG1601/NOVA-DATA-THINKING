import type { DbClient } from '../../config/database.js';
import { nowIso } from '../../shared/dates.js';
import type { AuthUser } from '../../shared/types.js';

export interface AuditExtra {
  field?: string | null;
  previousValue?: string | null;
  newValue?: string | null;
  reason?: string | null;
  previousStatus?: string | null;
  newStatus?: string | null;
}

export async function writeAudit<T extends { id: string }>(
  db: DbClient,
  user: AuthUser,
  action: string,
  record: T,
  before: unknown = null,
  extra: AuditExtra = {},
): Promise<void> {
  await db.auditLog.create({
    data: {
      actor: user.id,
      action,
      recordId: record.id,
      at: nowIso(),
      beforeJson: before == null ? null : JSON.stringify(before),
      afterJson: JSON.stringify(record),
      actorRole: user.role,
      field: extra.field ?? null,
      previousValue: extra.previousValue ?? null,
      newValue: extra.newValue ?? null,
      reason: extra.reason ?? null,
      previousStatus: extra.previousStatus ?? null,
      newStatus: extra.newStatus ?? (typeof (record as { status?: string }).status === 'string' ? (record as { status?: string }).status ?? null : null),
    },
  });
}

export async function listAudit(db: DbClient, limit = 500) {
  return db.auditLog.findMany({
    orderBy: { id: 'desc' },
    take: limit,
  });
}

export async function listAuditForRecord(db: DbClient, recordId: string, limit = 200) {
  return db.auditLog.findMany({
    where: { recordId },
    orderBy: { id: 'desc' },
    take: limit,
  });
}
