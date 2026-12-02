import { describe, expect, it } from 'vitest';
import { cashResponsibleOptions, hasPermission } from './permissions';

describe('permisos de cuadre', () => {
  it('permite al administrador crear un cuadre en nombre del cajero', () => {
    expect(hasPermission('administrador', 'create_reconciliation_as_admin')).toBe(true);
    expect(hasPermission('cajero', 'create_reconciliation_as_admin')).toBe(false);
    expect(hasPermission('cajero', 'create_reconciliation')).toBe(true);
  });

  it('Tesorería confirma y solicita corrección; el cajero no confirma', () => {
    expect(hasPermission('tesoreria', 'confirm_treasury_reconciliation')).toBe(true);
    expect(hasPermission('tesoreria', 'edit_treasury_values')).toBe(true);
    expect(hasPermission('administrador', 'edit_treasury_values')).toBe(false);
    expect(hasPermission('tesoreria', 'request_admin_correction')).toBe(true);
    expect(hasPermission('cajero', 'confirm_treasury_reconciliation')).toBe(false);
    expect(hasPermission('cajero', 'override_reconciliation_state')).toBe(false);
  });

  it('el administrador del sistema tiene todos los permisos', () => {
    expect(hasPermission('superadmin', 'override_reconciliation_state')).toBe(true);
    expect(hasPermission('superadmin', 'edit_system_values')).toBe(true);
    expect(hasPermission('superadmin', 'create_reconciliation_as_admin')).toBe(true);
    expect(hasPermission('superadmin', 'delete_expense')).toBe(true);
    expect(hasPermission('administrador', 'delete_expense')).toBe(false);
    expect(hasPermission('cajero', 'delete_unlinked_expense')).toBe(true);
    expect(hasPermission('administrador', 'delete_unlinked_expense')).toBe(false);
    expect(hasPermission('tesoreria', 'delete_transfer_evidence')).toBe(false);
    expect(hasPermission('superadmin', 'delete_cashier_cash')).toBe(true);
    expect(hasPermission('cajero', 'delete_cashier_cash')).toBe(false);
    expect(hasPermission('superadmin', 'revert_confirmed_cash')).toBe(true);
    expect(hasPermission('tesoreria', 'revert_confirmed_cash')).toBe(false);
    expect(hasPermission('superadmin', 'view_vps_metrics')).toBe(true);
    expect(hasPermission('gerencia', 'view_vps_metrics')).toBe(false);
    expect(hasPermission('superadmin', 'download_backup')).toBe(true);
    expect(hasPermission('gerencia', 'download_backup')).toBe(false);
    expect(hasPermission('administrador', 'download_backup')).toBe(false);
    expect(hasPermission('tesoreria', 'download_backup')).toBe(false);
    expect(hasPermission('superadmin', 'manage_app_settings')).toBe(true);
    expect(hasPermission('cajero', 'manage_app_settings')).toBe(false);
    expect(hasPermission('administrador', 'manage_app_settings')).toBe(false);
  });

  it('incluye al administrador actual como responsable, además de los cajeros de la sede', () => {
    const admin = { id: 'admin-1', name: 'Ana', role: 'administrador' as const, branches: ['norte'] };
    const cajero = { id: 'cajero-1', name: 'Luis', role: 'cajero' as const, branches: ['norte'] };
    const other = { id: 'cajero-2', name: 'Luz', role: 'cajero' as const, branches: ['sur'] };
    const options = cashResponsibleOptions([cajero, other, admin], 'norte', admin);
    expect(options.map((user) => user.id)).toEqual(['admin-1', 'cajero-1']);
  });
});
