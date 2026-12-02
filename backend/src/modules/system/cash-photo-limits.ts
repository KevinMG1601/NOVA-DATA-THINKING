import { Prisma } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import { nowIso } from '../../shared/dates.js';
import { requirePermission } from '../../shared/permissions.js';
import {
  CASH_PHOTO_LIMIT_CEILING,
  DEFAULT_CASH_PHOTO_LIMITS,
  type AuthUser,
  type CashPhotoLimits,
} from '../../shared/types.js';
import { writeAudit } from '../audit/audit.service.js';

export const CASH_PHOTO_LIMITS_KEY = 'cash_photo_limits';

function asLimit(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

export function parseCashPhotoLimits(value: unknown): CashPhotoLimits {
  const raw = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  return {
    transfer: asLimit(raw.transfer, 1, CASH_PHOTO_LIMIT_CEILING.transfer, DEFAULT_CASH_PHOTO_LIMITS.transfer),
    card: asLimit(raw.card, 1, CASH_PHOTO_LIMIT_CEILING.card, DEFAULT_CASH_PHOTO_LIMITS.card),
    notes: asLimit(raw.notes, 0, CASH_PHOTO_LIMIT_CEILING.notes, DEFAULT_CASH_PHOTO_LIMITS.notes),
  };
}

export async function readCashPhotoLimits(db: DbClient): Promise<CashPhotoLimits> {
  const row = await db.appSetting.findUnique({ where: { key: CASH_PHOTO_LIMITS_KEY } });
  return parseCashPhotoLimits(row?.value);
}

export async function getCashPhotoLimits(db: DbClient, _user: AuthUser): Promise<CashPhotoLimits> {
  return readCashPhotoLimits(db);
}

export async function saveCashPhotoLimits(
  db: DbClient,
  user: AuthUser,
  data: Record<string, unknown>,
): Promise<CashPhotoLimits> {
  requirePermission(user, 'manage_app_settings');
  const next = parseCashPhotoLimits(data);
  const previous = await readCashPhotoLimits(db);
  await db.appSetting.upsert({
    where: { key: CASH_PHOTO_LIMITS_KEY },
    create: {
      key: CASH_PHOTO_LIMITS_KEY,
      value: next as Prisma.InputJsonValue,
      updatedAt: nowIso(),
      updatedBy: user.id,
    },
    update: {
      value: next as Prisma.InputJsonValue,
      updatedAt: nowIso(),
      updatedBy: user.id,
    },
  });
  await writeAudit(db, user, 'settings.cash_photo_limits', { id: CASH_PHOTO_LIMITS_KEY, ...next }, previous);
  return next;
}
