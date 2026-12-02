import { getApps } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { prisma } from '../../config/database.js';
import { firebaseAdminConfigured } from '../../config/firebase.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import type { AuthUser } from '../../shared/types.js';
import { toAuthUser } from '../users/user.repository.js';
import {
  kindOf,
  PUSH_MESSAGES,
  pushDeepLink,
  shouldReceivePush,
} from './notification.service.js';

const STALE_TOKEN = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

type PushRecord = {
  id?: string;
  branch?: string;
  cashier?: string;
  date?: string;
};

export function notifyPush(action: string, record: unknown, actor: AuthUser): void {
  void dispatchPushNotification(action, record, actor).catch((error) => {
    logger.warn({ err: error, action }, 'push_dispatch_failed');
  });
}

export async function dispatchPushNotification(action: string, record: unknown, actor: AuthUser): Promise<void> {
  const copy = PUSH_MESSAGES[action];
  if (!copy || env.demo || !firebaseAdminConfigured() || getApps().length === 0) return;
  const payload = asPushRecord(record);
  if (!payload.id || !payload.branch) return;

  const users = await prisma.user.findMany({ where: { active: true } });
  const recipients = users
    .map((row) => ({
      user: toAuthUser(row),
      prefs: { cash: row.notifyCash, losses: row.notifyLosses, expenses: row.notifyExpenses },
    }))
    .filter(({ user, prefs }) => shouldReceivePush(user, action, payload, actor.id, prefs));
  if (!recipients.length) return;

  const tokens = await prisma.pushToken.findMany({
    where: { userId: { in: recipients.map(({ user }) => user.id) } },
  });
  if (!tokens.length) return;

  const branch = await prisma.branch.findUnique({ where: { id: payload.branch } });
  const kind = kindOf(action);
  const title = copy[0];
  const detail = [branch?.name ?? payload.branch, payload.date].filter(Boolean).join(' · ');
  const body = detail ? `${copy[1]} ${detail}.` : copy[1];
  const url = pushDeepLink(kind, payload.id, action);

  const stale: string[] = [];
  for (const chunk of chunks(tokens.map((row) => row.token), 500)) {
    const response = await getMessaging().sendEachForMulticast({
      tokens: chunk,
      notification: { title, body },
      data: {
        title,
        body,
        url,
        kind,
        record_id: payload.id,
      },
      webpush: {
        headers: { Urgency: 'high' },
        notification: { title, body },
        fcmOptions: { link: url },
      },
    });
    response.responses.forEach((item, index) => {
      const token = chunk[index];
      if (item.success || !token) return;
      const code = typeof item.error?.code === 'string' ? item.error.code : '';
      if (STALE_TOKEN.has(code)) stale.push(token);
    });
  }
  if (stale.length) {
    await prisma.pushToken.deleteMany({ where: { token: { in: stale } } });
  }
}

function asPushRecord(value: unknown): PushRecord {
  if (!value || typeof value !== 'object') return {};
  const row = value as Record<string, unknown>;
  const record: PushRecord = {};
  if (typeof row.id === 'string') record.id = row.id;
  if (typeof row.branch === 'string') record.branch = row.branch;
  if (typeof row.cashier === 'string') record.cashier = row.cashier;
  if (typeof row.date === 'string') record.date = row.date;
  return record;
}

function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}
