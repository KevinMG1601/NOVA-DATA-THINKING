import {
  CASH_ADMIN_CORRECTION,
  CASH_CASHIER_CORRECTION,
  CASH_CORRECTIONS_PENDING,
  CASH_CREATED,
  CASH_DRAFT,
  CASH_RESUBMITTED,
  CASH_REVIEWED,
  type CashClosing,
} from '@/types';

export function inAdminQueue(item: Pick<CashClosing, 'status' | 'review_return_to'>): boolean {
  if (item.status === CASH_CREATED || item.status === CASH_ADMIN_CORRECTION || item.status === CASH_CORRECTIONS_PENDING) return true;
  return item.status === CASH_RESUBMITTED && item.review_return_to !== 'treasury';
}

export function inTreasuryQueue(item: Pick<CashClosing, 'status' | 'review_return_to'>): boolean {
  if (item.status === CASH_REVIEWED) return true;
  return item.status === CASH_RESUBMITTED && item.review_return_to === 'treasury';
}

export function inCashierCorrection(item: Pick<CashClosing, 'status'>): boolean {
  return item.status === CASH_CASHIER_CORRECTION || item.status === CASH_CORRECTIONS_PENDING;
}

export function isDraft(status: string): boolean {
  return status === CASH_DRAFT;
}

export function openCorrections(item: CashClosing) {
  return (item.corrections || []).filter((row) => ['Abierta', 'Leída', 'Respondida'].includes(row.status));
}

export function unansweredCorrections(item: CashClosing) {
  return (item.corrections || []).filter((row) => ['Abierta', 'Leída'].includes(row.status));
}

export function hasOpenAdminCorrection(item: CashClosing, userId?: string) {
  return unansweredCorrections(item).some(
    (row) => row.assignee_type === 'admin' && (!userId || row.assignee_id === userId),
  );
}

export function adminSalesLocked(item: Pick<CashClosing, 'sales'>, role?: string): boolean {
  if (role === 'superadmin') return false;
  return item.sales != null;
}
