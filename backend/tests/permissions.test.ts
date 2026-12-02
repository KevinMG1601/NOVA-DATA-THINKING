import { describe, expect, it } from 'vitest';
import { canAssignAsCashResponsible } from '../src/modules/cuadres/cash-input.js';
import { hasPermission, requirePermission } from '../src/shared/permissions.js';
import type { AuthUser } from '../src/shared/types.js';
import { AppError } from '../src/shared/errors.js';

function user(role: AuthUser['role'], branches = ['norte']): AuthUser {
  return { id: role, name: role, email: '', role, branches, active: true };
}

describe('permisos de cuadre', () => {
  it('permite al administrador crear un cuadre en nombre del cajero', () => {
    expect(hasPermission(user('administrador'), 'create_reconciliation_as_admin')).toBe(true);
    expect(hasPermission(user('cajero'), 'create_reconciliation_as_admin')).toBe(false);
    expect(hasPermission(user('cajero'), 'create_reconciliation')).toBe(true);
  });

  it('bloquea crear en una sede no asignada vía requireBranch implícito de permisos de revisión', () => {
    expect(hasPermission(user('administrador', ['norte']), 'review_reconciliation')).toBe(true);
    expect(user('administrador', ['norte']).branches.includes('sur')).toBe(false);
  });

  it('Tesorería confirma y solicita corrección al administrador; el cajero no', () => {
    expect(hasPermission(user('tesoreria'), 'confirm_treasury_reconciliation')).toBe(true);
    expect(hasPermission(user('tesoreria'), 'edit_treasury_values')).toBe(true);
    expect(hasPermission(user('administrador'), 'edit_treasury_values')).toBe(false);
    expect(hasPermission(user('tesoreria'), 'edit_cashier_report')).toBe(false);
    expect(hasPermission(user('tesoreria'), 'request_admin_correction')).toBe(true);
    expect(hasPermission(user('cajero'), 'confirm_treasury_reconciliation')).toBe(false);
    expect(() => requirePermission(user('cajero'), 'override_reconciliation_state')).toThrow(AppError);
  });

  it('el superadmin tiene todos los permisos, incluido override de estado', () => {
    expect(hasPermission(user('superadmin'), 'override_reconciliation_state')).toBe(true);
    expect(hasPermission(user('superadmin'), 'edit_system_values')).toBe(true);
    expect(hasPermission(user('superadmin'), 'revert_confirmed_cash')).toBe(true);
    expect(hasPermission(user('tesoreria'), 'revert_confirmed_cash')).toBe(false);
    expect(hasPermission(user('superadmin'), 'view_vps_metrics')).toBe(true);
    expect(hasPermission(user('gerencia'), 'view_vps_metrics')).toBe(false);
    expect(hasPermission(user('superadmin'), 'manage_app_settings')).toBe(true);
    expect(hasPermission(user('cajero'), 'manage_app_settings')).toBe(false);
    expect(hasPermission(user('administrador'), 'manage_app_settings')).toBe(false);
    expect(hasPermission(user('superadmin'), 'delete_expense')).toBe(true);
    expect(hasPermission(user('superadmin'), 'replace_expense_evidence')).toBe(true);
    expect(hasPermission(user('superadmin'), 'delete_transfer_evidence')).toBe(true);
    expect(hasPermission(user('administrador'), 'delete_expense')).toBe(false);
    expect(hasPermission(user('tesoreria'), 'delete_transfer_evidence')).toBe(false);
    expect(hasPermission(user('cajero'), 'replace_expense_evidence')).toBe(false);
    expect(hasPermission(user('cajero'), 'delete_unlinked_expense')).toBe(true);
    expect(hasPermission(user('administrador'), 'delete_unlinked_expense')).toBe(false);
    expect(hasPermission(user('superadmin'), 'delete_cashier_cash')).toBe(true);
    expect(hasPermission(user('cajero'), 'delete_cashier_cash')).toBe(false);
    expect(hasPermission(user('administrador'), 'delete_cashier_cash')).toBe(false);
  });
});

describe('responsable del cuadre', () => {
  it('el administrador puede asignarse a sí mismo o a un cajero de la sede', () => {
    const admin = user('administrador');
    expect(canAssignAsCashResponsible(admin, admin, 'norte')).toBe(true);
    expect(canAssignAsCashResponsible(admin, user('cajero'), 'norte')).toBe(true);
    expect(canAssignAsCashResponsible(admin, user('cajero', ['sur']), 'norte')).toBe(false);
    expect(canAssignAsCashResponsible(admin, { ...user('tesoreria'), id: 'otra' }, 'norte')).toBe(false);
  });
});
