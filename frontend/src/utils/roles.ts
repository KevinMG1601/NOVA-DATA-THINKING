import type { Role } from '@/types';

export const ROLE_LABELS: Record<Role, string> = {
  cajero: 'Cajero',
  administrador: 'Administrador de sede',
  jefe: 'Jefe de área',
  tesoreria: 'Tesorería',
  ingeniera: 'Ingeniera',
  gerencia: 'Gerencia',
  superadmin: 'Administrador del sistema',
};

export const CASH_ROLES: Role[] = ['cajero', 'administrador', 'tesoreria', 'gerencia', 'superadmin'];
export const LOSS_ROLES: Role[] = ['administrador', 'jefe', 'ingeniera', 'gerencia', 'superadmin'];
export const EXPENSE_ROLES: Role[] = ['cajero', 'administrador', 'tesoreria', 'gerencia', 'superadmin'];

export function isInventedUserId(id: string): boolean {
  return /^[0-9a-f]{32}$/.test(id);
}

export function can(role: Role | undefined, ...allowed: Role[]): boolean {
  if (!role) return false;
  return role === 'superadmin' || allowed.includes(role);
}

export function cashOnlyDashboard(role: Role): boolean {
  return role === 'cajero' || role === 'tesoreria';
}

export function lossOnlyDashboard(role: Role): boolean {
  return role === 'jefe' || role === 'ingeniera';
}
