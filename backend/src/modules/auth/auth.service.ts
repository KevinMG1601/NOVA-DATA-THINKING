import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import { ensure } from '../../shared/errors.js';
import { CASH_READ, LOSS_READ, type AuthUser } from '../../shared/types.js';
import { listAudit } from '../audit/audit.service.js';
import { listBranches } from '../catalog/catalog.service.js';
import { isVisible } from '../../shared/access.js';
import { createDemoSession } from './demo-sessions.js';

export async function demoLogin(userId: unknown) {
  ensure(env.demo, 'Acceso de prueba deshabilitado.', 404);
  const user = await prisma.user.findUnique({ where: { id: String(userId ?? '') } });
  ensure(user?.active, 'Perfil inválido.', 401, 'UNAUTHENTICATED');
  return { token: createDemoSession(user.id) };
}

export async function me(user: AuthUser) {
  const branches = await listBranches(prisma, user);
  return {
    user,
    branches,
    role: user.role,
    session: { active: true },
  };
}

export async function configPayload() {
  const payload: {
    demo: boolean;
    firebase: {
      apiKey: string;
      authDomain: string;
      projectId: string;
      messagingSenderId: string;
      appId: string;
      vapidKey: string;
    };
    profiles?: Array<{ id: string; name: string; role: string }>;
  } = {
    demo: env.demo,
    firebase: {
      apiKey: env.FIREBASE_API_KEY,
      authDomain: `${env.FIREBASE_PROJECT_ID}.firebaseapp.com`,
      projectId: env.FIREBASE_PROJECT_ID,
      messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID,
      appId: env.FIREBASE_APP_ID,
      vapidKey: env.FIREBASE_VAPID_KEY,
    },
  };
  if (env.demo) {
    const users = await prisma.user.findMany({ where: { active: true }, orderBy: { name: 'asc' } });
    payload.profiles = users.map((user) => ({ id: user.id, name: user.name, role: user.role }));
  }
  return payload;
}

export async function state(user: AuthUser) {
  return me(user);
}

export async function visibleAudit(user: AuthUser) {
  const rows = await listAudit(prisma, 500);
  const result = [];
  for (const row of rows) {
    const after = JSON.parse(row.afterJson) as { branch?: string; cashier?: string };
    const kind = row.action.startsWith('cash.') ? 'cash' : row.action.startsWith('loss.') ? 'losses' : null;
    if (
      user.role === 'superadmin' ||
      (kind &&
        (kind === 'cash' ? CASH_READ : LOSS_READ).includes(user.role) &&
        after.branch &&
        isVisible(user, { branch: after.branch, cashier: after.cashier }, kind))
    ) {
      result.push({
        id: Number(row.id),
        actor: row.actor,
        action: row.action,
        record_id: row.recordId,
        at: row.at,
        before_json: row.beforeJson,
        after_json: row.afterJson,
      });
    }
  }
  return result;
}

export async function health() {
  await prisma.$queryRaw`SELECT 1`;
  return { status: 'ok', database: 'connected' };
}
