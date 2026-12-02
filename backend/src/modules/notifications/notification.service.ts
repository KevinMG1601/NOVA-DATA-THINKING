import type { DbClient } from '../../config/database.js';
import { env } from '../../config/env.js';
import { isVisible } from '../../shared/access.js';
import { nowIso } from '../../shared/dates.js';
import { ensure } from '../../shared/errors.js';
import { CASH_READ, LOSS_READ, type AuthUser } from '../../shared/types.js';

export const PUSH_MESSAGES: Record<string, [string, string]> = {
  'cash.create': ['Cuadre recibido', 'Hay un cuadre nuevo para revisión.'],
  'cash.review': ['Cuadre listo para Tesorería', 'El administrador envió el cuadre a Tesorería.'],
  'cash.confirm': ['Cuadre confirmado', 'Tesorería confirmó el cuadre.'],
  'cash.day': ['Cierre del día', 'Tesorería guardó el resumen del día.'],
  'cash.correction.cashier': ['Corrección solicitada al cajero', 'Debes corregir campos del cuadre.'],
  'cash.correction.admin': ['Corrección solicitada al administrador', 'Debes corregir datos administrativos del cuadre.'],
  'cash.correction.responded': ['Corrección respondida', 'El responsable envió la corrección del cuadre.'],
  'cash.correction.resolved': ['Corrección resuelta', 'La solicitud de corrección quedó resuelta.'],
  'cash.admin_corrected': ['Cuadre corregido por administrador', 'El administrador corrigió valores del cuadre.'],
  'cash.transfer.clarification': ['Transferencia que requiere aclaración', 'Tesorería pidió aclarar un comprobante.'],
  'loss.create': ['Baja reportada', 'Hay un reporte de baja pendiente de revisión.'],
  'loss.review': ['Baja revisada', 'La ingeniera registró su decisión sobre la baja.'],
  'loss.authorize': ['Baja autorizada', 'Se registró la autorización para exportar la novedad de nómina.'],
  'expense.create': ['Gasto registrado', 'El gasto se adjuntará al cuadre de su jornada.'],
};

export type NotificationKind = 'cash' | 'losses' | 'expenses';

export function kindOf(action: string): NotificationKind {
  if (action.startsWith('cash.')) return 'cash';
  if (action.startsWith('expense.')) return 'expenses';
  return 'losses';
}

export type PushPreferenceMap = Partial<Record<NotificationKind, boolean>>;

export function allowedPushKinds(role: AuthUser['role']): NotificationKind[] {
  const kinds: NotificationKind[] = [];
  if (role === 'superadmin' || CASH_READ.includes(role)) {
    kinds.push('cash', 'expenses');
  }
  if (role === 'superadmin' || LOSS_READ.includes(role)) {
    kinds.push('losses');
  }
  return kinds;
}

export function shouldReceivePush(
  user: AuthUser,
  action: string,
  record: { branch?: string; cashier?: string; notify_user_ids?: string[] },
  actorId: string,
  prefs?: PushPreferenceMap,
): boolean {
  if (!user.active || user.id === actorId || !PUSH_MESSAGES[action]) return false;
  const kind = kindOf(action);
  const allowed = kind === 'losses' ? LOSS_READ : CASH_READ;
  if (user.role !== 'superadmin' && !allowed.includes(user.role)) return false;
  if (prefs && prefs[kind] === false) return false;
  if (Array.isArray(record.notify_user_ids) && record.notify_user_ids.length) {
    return record.notify_user_ids.includes(user.id);
  }
  return Boolean(record.branch && isVisible(user, { branch: record.branch, cashier: record.cashier }, kind));
}

export function pushDeepLink(kind: NotificationKind, recordId: string, action?: string): string {
  const origin = (env.FRONTEND_URL || (env.production ? 'https://nova.example.com' : 'http://127.0.0.1:5173')).replace(/\/$/, '');
  if (action === 'cash.day') return `${origin}/app/cierre-dia/${recordId}`;
  if (kind === 'cash') return `${origin}/app/cuadres/${recordId}`;
  if (kind === 'losses') return `${origin}/app/bajas/${recordId}`;
  return `${origin}/app/gastos`;
}

export async function listNotifications(db: DbClient, user: AuthUser) {
  const seen = new Set(
    (await db.notificationRead.findMany({ where: { userId: user.id } })).map((row) => row.eventId.toString()),
  );
  const rows = await db.auditLog.findMany({
    where: { action: { in: Object.keys(PUSH_MESSAGES) } },
    orderBy: { id: 'desc' },
    take: 400,
  });
  const result: Array<{
    id: number;
    kind: 'cash' | 'losses' | 'expenses';
    record_id: string;
    branch: string;
    date: string;
    at: string;
    title: string;
    message: string;
    read: boolean;
  }> = [];
  for (const row of rows) {
    const copy = PUSH_MESSAGES[row.action];
    if (!copy) continue;
    const kind = kindOf(row.action);
    const allowed = kind === 'losses' ? LOSS_READ : CASH_READ;
    if (user.role !== 'superadmin' && !allowed.includes(user.role)) continue;
    let record: { branch?: string; date?: string; cashier?: string; notify_user_ids?: string[] };
    try {
      record = JSON.parse(row.afterJson) as typeof record;
    } catch {
      continue;
    }
    if (!shouldReceivePush(user, row.action, record, row.actor)) continue;
    result.push({
      id: Number(row.id),
      kind,
      record_id: row.recordId,
      branch: record.branch ?? '',
      date: record.date ?? '',
      at: row.at,
      title: copy[0],
      message: copy[1],
      read: seen.has(row.id.toString()),
    });
    if (result.length >= 200) break;
  }
  return result;
}

export async function markRead(db: DbClient, user: AuthUser, eventId: number) {
  const notifications = await listNotifications(db, user);
  ensure(notifications.some((item) => item.id === eventId), 'Notificación no encontrada.', 404);
  await db.notificationRead.upsert({
    where: { userId_eventId: { userId: user.id, eventId: BigInt(eventId) } },
    create: { userId: user.id, eventId: BigInt(eventId) },
    update: {},
  });
  return { ok: true };
}

export async function markAllRead(db: DbClient, user: AuthUser) {
  const notifications = await listNotifications(db, user);
  const unread = notifications.filter((item) => !item.read);
  if (unread.length === 0) {
    return { ok: true, marked: 0 };
  }
  const eventIds = unread.map((item) => BigInt(item.id));
  await db.notificationRead.deleteMany({
    where: { userId: user.id, eventId: { in: eventIds } },
  });
  await db.notificationRead.createMany({
    data: eventIds.map((eventId) => ({ userId: user.id, eventId })),
    skipDuplicates: true,
  });
  return { ok: true, marked: unread.length };
}

function readPushToken(value: unknown): string {
  const token = typeof value === 'string' ? value.trim() : '';
  ensure(token.length >= 20 && token.length <= 4096, 'Token de avisos inválido.');
  return token;
}

export async function savePushToken(db: DbClient, user: AuthUser, body: unknown, userAgent = '') {
  const data = body && typeof body === 'object' ? body as { token?: unknown } : {};
  const token = readPushToken(data.token);
  const now = nowIso();
  await db.pushToken.upsert({
    where: { token },
    create: {
      token,
      userId: user.id,
      userAgent: userAgent.slice(0, 240),
      createdAt: now,
      updatedAt: now,
    },
    update: {
      userId: user.id,
      userAgent: userAgent.slice(0, 240),
      updatedAt: now,
    },
  });
  return { ok: true };
}

export async function removePushToken(db: DbClient, user: AuthUser, body: unknown) {
  const data = body && typeof body === 'object' ? body as { token?: unknown } : {};
  const token = readPushToken(data.token);
  await db.pushToken.deleteMany({ where: { token, userId: user.id } });
  return { ok: true };
}

export async function getPushPreferences(db: DbClient, user: AuthUser) {
  const row = await db.user.findUnique({ where: { id: user.id } });
  const available = allowedPushKinds(user.role);
  return {
    cash: available.includes('cash') && (row?.notifyCash ?? true),
    losses: available.includes('losses') && (row?.notifyLosses ?? true),
    expenses: available.includes('expenses') && (row?.notifyExpenses ?? true),
    available,
  };
}

export async function savePushPreferences(db: DbClient, user: AuthUser, body: unknown) {
  const data = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const available = allowedPushKinds(user.role);
  const update: { notifyCash?: boolean; notifyLosses?: boolean; notifyExpenses?: boolean } = {};
  if (available.includes('cash') && typeof data.cash === 'boolean') update.notifyCash = data.cash;
  if (available.includes('losses') && typeof data.losses === 'boolean') update.notifyLosses = data.losses;
  if (available.includes('expenses') && typeof data.expenses === 'boolean') update.notifyExpenses = data.expenses;
  if (Object.keys(update).length) {
    await db.user.update({ where: { id: user.id }, data: update });
  }
  return getPushPreferences(db, user);
}

