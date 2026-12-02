import type { DbClient } from '../config/database.js';
import { ensure } from './errors.js';
import { CASH_CONFIRMED, CASH_DRAFT, CASH_READ, LOSS_READ, type AuthUser, type Role } from './types.js';

export function requireRole(user: AuthUser, allowed: readonly Role[]): void {
  ensure(user.role === 'superadmin' || allowed.includes(user.role), 'No tienes permiso para esta acción.', 403, 'FORBIDDEN');
}

export function requireBranch(user: AuthUser, branch: unknown): asserts branch is string {
  ensure(typeof branch === 'string' && user.branches.includes(branch), 'No tienes acceso a esta sede.', 403, 'FORBIDDEN');
}

export function isVisible(user: AuthUser, item: {
  branch: string;
  cashier?: string | undefined;
  status?: string | undefined;
  createdBy?: string | null;
}, kind: 'cash' | 'expenses' | 'losses'): boolean {
  if (kind === 'cash' && item.status === CASH_DRAFT) {
    if (user.role === 'superadmin') return true;
    if (!user.branches.includes(item.branch)) return false;
    return user.id === item.createdBy || user.id === item.cashier;
  }
  if (!user.branches.includes(item.branch)) return false;
  return !(kind !== 'losses' && user.role === 'cajero' && item.cashier !== user.id);
}

export function hideCashierDifference<T extends { status: string; difference: number | null; calculated_difference: number | null }>(
  user: AuthUser,
  item: T,
): T {
  if (user.role === 'cajero' && item.status !== CASH_CONFIRMED) {
    return { ...item, difference: null, calculated_difference: null };
  }
  return item;
}

export function readRolesFor(kind: 'cash' | 'expenses' | 'losses'): readonly Role[] {
  return kind === 'losses' ? LOSS_READ : CASH_READ;
}

export async function lockBranchDay(db: DbClient, branch: string, date: string): Promise<void> {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`branch-day:${branch}:${date}`}, 0))`;
}
