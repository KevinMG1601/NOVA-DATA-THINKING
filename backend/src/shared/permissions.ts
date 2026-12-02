import { ensure } from './errors.js';
import { type AuthUser, type Role } from './types.js';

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

export function hasPermission(user: AuthUser, permission: Permission): boolean {
  if (!user.active) return false;
  if (user.role === 'superadmin') return true;
  return (PERMISSIONS[permission] as readonly Role[]).includes(user.role);
}

export function requirePermission(user: AuthUser, permission: Permission): void {
  ensure(hasPermission(user, permission), 'No tienes permiso para esta acción.', 403, 'FORBIDDEN');
}

export function permissionsFor(user: AuthUser): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((permission) => hasPermission(user, permission));
}
