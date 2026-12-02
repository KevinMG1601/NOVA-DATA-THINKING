import {
  CASH_ADMIN_CORRECTION,
  CASH_CANCELLED,
  CASH_CASHIER_CORRECTION,
  CASH_CONFIRMED,
  CASH_CORRECTIONS_PENDING,
  CASH_CREATED,
  CASH_DRAFT,
  CASH_RESUBMITTED,
  CASH_REVIEWED,
  CORRECTION_BLOCKING,
  CORRECTION_OPEN,
} from './types.js';

export interface CashStatusView {
  status: string;
  reviewReturnTo?: string | null;
}

export function isDraft(status: string): boolean {
  return status === CASH_DRAFT;
}

export function isConfirmed(status: string): boolean {
  return status === CASH_CONFIRMED;
}

export function isCancelled(status: string): boolean {
  return status === CASH_CANCELLED;
}

export function inAdminQueue(item: CashStatusView): boolean {
  if (item.status === CASH_CREATED || item.status === CASH_ADMIN_CORRECTION || item.status === CASH_CORRECTIONS_PENDING) {
    return true;
  }
  return item.status === CASH_RESUBMITTED && item.reviewReturnTo !== 'treasury';
}

export function inTreasuryQueue(item: CashStatusView): boolean {
  if (item.status === CASH_REVIEWED) return true;
  return item.status === CASH_RESUBMITTED && item.reviewReturnTo === 'treasury';
}

export function inCashierCorrection(item: CashStatusView): boolean {
  return item.status === CASH_CASHIER_CORRECTION || item.status === CASH_CORRECTIONS_PENDING;
}

export function statusAfterCorrectionRequests(types: Array<'cashier' | 'admin'>, origin: 'admin' | 'treasury'): string {
  const unique = new Set(types);
  if (unique.has('cashier') && unique.has('admin')) return CASH_CORRECTIONS_PENDING;
  if (unique.has('admin')) return CASH_ADMIN_CORRECTION;
  if (unique.has('cashier')) return CASH_CASHIER_CORRECTION;
  return origin === 'treasury' ? CASH_REVIEWED : CASH_CREATED;
}

export function isCorrectionBlocking(status: string): boolean {
  return (CORRECTION_BLOCKING as readonly string[]).includes(status);
}

export function isCorrectionOpen(status: string): boolean {
  return (CORRECTION_OPEN as readonly string[]).includes(status);
}

export function blocksTreasuryConfirm(status: string): boolean {
  return isCorrectionOpen(status);
}

export function lockedForEdits(status: string, permissionOverride = false): boolean {
  if (permissionOverride) return false;
  return status === CASH_CONFIRMED || status === CASH_CANCELLED;
}

export function salesLockedForReview(sales: bigint | number | null | undefined, role: string): boolean {
  return sales != null && role !== 'superadmin';
}

const CORRECTION_STATES = [CASH_CASHIER_CORRECTION, CASH_ADMIN_CORRECTION, CASH_CORRECTIONS_PENDING] as const;

/**
 * Estados a los que el superadmin puede mover un cuadre a mano.
 * Confirmar es de Tesorería, revertir la confirmación y anular tienen su propia ruta.
 */
export const OVERRIDE_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  [CASH_CREATED]: [CASH_REVIEWED],
  [CASH_CASHIER_CORRECTION]: [CASH_CREATED, CASH_RESUBMITTED, CASH_REVIEWED],
  [CASH_ADMIN_CORRECTION]: [CASH_CREATED, CASH_RESUBMITTED, CASH_REVIEWED],
  [CASH_CORRECTIONS_PENDING]: [CASH_CREATED, CASH_RESUBMITTED, CASH_REVIEWED],
  [CASH_RESUBMITTED]: [CASH_CREATED, CASH_REVIEWED, ...CORRECTION_STATES],
  [CASH_REVIEWED]: [CASH_CREATED, ...CORRECTION_STATES],
};

export function overrideAllowed(from: string, to: string): boolean {
  return (OVERRIDE_TRANSITIONS[from] ?? []).includes(to);
}
