import type { Role } from '@/types';

export const PERMISSIONS = {
  create_reconciliation: ['cajero'],
  create_reconciliation_as_admin: ['administrador'],
  request_cashier_correction: ['administrador', 'tesoreria'],
  request_admin_correction: ['tesoreria'],
  respond_to_correction: ['cajero', 'administrador'],
  edit_cashier_report: ['administrador'],
  edit_treasury_values: ['tesoreria'],
  edit_admin_values: ['administrador'],
  edit_system_values: ['superadmin'],
  review_reconciliation: ['administrador'],
  confirm_treasury_reconciliation: ['tesoreria'],
  confirm_transfer_evidence: ['tesoreria'],
  view_audit_history: ['gerencia', 'tesoreria', 'ingeniera'],
  override_reconciliation_state: ['superadmin'],
  delete_expense: ['superadmin'],
  delete_unlinked_expense: ['cajero'],
  replace_expense_evidence: ['superadmin'],
  delete_transfer_evidence: ['superadmin'],
  delete_cashier_cash: ['superadmin'],
  revert_confirmed_cash: ['superadmin'],
  view_vps_metrics: ['superadmin'],
  download_backup: ['superadmin'],
  manage_app_settings: ['superadmin'],
} as const;

export type Permission = keyof typeof PERMISSIONS;

export function hasPermission(role: Role | undefined, permission: Permission): boolean {
  if (!role) return false;
  if (role === 'superadmin') return true;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export function cashResponsibleOptions<T extends { id: string; name: string; role: Role; branches?: string[] }>(
  users: T[],
  branch: string,
  currentUser: T | null | undefined,
): T[] {
  const cashiers = users.filter((user) => user.role === 'cajero' && (user.branches || []).includes(branch));
  if (!currentUser || currentUser.role === 'cajero') return cashiers;
  if (cashiers.some((user) => user.id === currentUser.id)) return cashiers;
  return [currentUser, ...cashiers];
}
