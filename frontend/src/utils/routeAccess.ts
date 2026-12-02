/**
 * Matriz cliente de rutas/menú.
 *
 * Fuente de verdad de autorización: la API Express. El menú solo oculta pantallas.
 * RoleGuard y el Sidebar solo ocultan UI; nunca sustituyen la verificación del API.
 * superadmin pasa `can()` siempre, aunque no figure en arrays locales.
 */
import type { Role } from '@/types';
import { CASH_ROLES, EXPENSE_ROLES, LOSS_ROLES, can } from '@/utils/roles';
export type NavIconName = 'home' | 'cash' | 'day' | 'reports' | 'losses' | 'expenses' | 'products' | 'settings' | 'bell' | 'pin' | 'server';

export const DAY_ROLES: Role[] = ['tesoreria', 'gerencia', 'superadmin'];
export const EPICO_VIEW_ROLES: Role[] = ['gerencia', 'tesoreria', 'administrador', 'ingeniera', 'superadmin'];
export const DAY_CREATE_ROLES: Role[] = ['tesoreria', 'superadmin'];
export const ADMIN_ROLES: Role[] = ['superadmin'];
export const PRODUCT_ROLES: Role[] = ['ingeniera', 'superadmin'];
export const CASH_CREATE_ROLES: Role[] = ['cajero', 'administrador', 'superadmin'];
export const LOSS_CREATE_ROLES: Role[] = ['administrador', 'jefe', 'superadmin'];
export const EXPENSE_CREATE_ROLES: Role[] = ['cajero', 'superadmin'];

export interface RouteAccessRule {
  path: string;
  roles: Role[] | null; // null = cualquier autenticado
  nav?: boolean;
  label?: string;
  icon?: NavIconName;
}

/** Rutas protegidas y roles de UI esperados (además de superadmin vía `can`). */
export const ROUTE_ACCESS: RouteAccessRule[] = [
  { path: '/app', roles: null, nav: true, label: 'Inicio', icon: 'home' },
  { path: '/app/cuadres', roles: CASH_ROLES, nav: true, label: 'Cuadres de caja', icon: 'cash' },
  { path: '/app/cuadres/nuevo', roles: CASH_CREATE_ROLES },
  { path: '/app/cuadres/:id', roles: CASH_ROLES },
  { path: '/app/bajas', roles: LOSS_ROLES, nav: true, label: 'Bajas', icon: 'losses' },
  { path: '/app/bajas/nueva', roles: LOSS_CREATE_ROLES },
  { path: '/app/bajas/:id', roles: LOSS_ROLES },
  { path: '/app/gastos', roles: EXPENSE_ROLES, nav: true, label: 'Gastos de caja', icon: 'expenses' },
  { path: '/app/gastos/nuevo', roles: EXPENSE_CREATE_ROLES },
  { path: '/app/reportes', roles: DAY_ROLES, nav: true, label: 'Reportes', icon: 'reports' },
  { path: '/app/ventas-epico', roles: EPICO_VIEW_ROLES, nav: true, label: 'Venta comparativa', icon: 'cash' },
  { path: '/app/sistema/epico', roles: ADMIN_ROLES, nav: true, label: 'Integración Epico', icon: 'settings' },
  { path: '/app/productos', roles: PRODUCT_ROLES, nav: true, label: 'Productos', icon: 'products' },
  { path: '/app/admin', roles: ADMIN_ROLES, nav: true, label: 'Configuración', icon: 'settings' },
  { path: '/app/sistema', roles: ADMIN_ROLES, nav: true, label: 'Servidor', icon: 'server' },
  { path: '/app/notificaciones', roles: null, nav: true, label: 'Notificaciones', icon: 'bell' },
];

export function navLinks(): Array<{ to: string; label: string; icon: NavIconName; roles: Role[] | null }> {
  return ROUTE_ACCESS
    .filter((rule) => rule.nav && rule.label && rule.icon)
    .map((rule) => ({
      to: rule.path,
      label: rule.label as string,
      icon: rule.icon as NavIconName,
      roles: rule.roles,
    }));
}

export function canAccessPath(role: Role | undefined, path: string): boolean {
  const rule = ROUTE_ACCESS.find((item) => item.path === path);
  if (!rule) return false;
  if (!rule.roles) return Boolean(role);
  return can(role, ...rule.roles);
}

export function visibleNavForRole(role: Role | undefined) {
  return navLinks().filter((link) => !link.roles || can(role, ...link.roles));
}
