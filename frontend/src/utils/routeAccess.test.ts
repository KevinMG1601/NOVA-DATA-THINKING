import { describe, expect, it } from 'vitest';
import { canAccessPath, visibleNavForRole, ROUTE_ACCESS, DAY_ROLES } from './routeAccess';
import type { Role } from '@/types';

const ALL: Role[] = ['cajero', 'administrador', 'jefe', 'tesoreria', 'ingeniera', 'gerencia', 'superadmin'];

describe('matriz rol → ruta/menú (UI; SoT = servidor)', () => {
  it('documenta reportes solo para tesorería/gerencia/superadmin', () => {
    expect(DAY_ROLES).toEqual(['tesoreria', 'gerencia', 'superadmin']);
    expect(canAccessPath('tesoreria', '/app/reportes')).toBe(true);
    expect(canAccessPath('cajero', '/app/reportes')).toBe(false);
    expect(canAccessPath('administrador', '/app/reportes')).toBe(false);
  });

  it('el menú de tesorería incluye cuadres, gastos y reportes', () => {
    const paths = visibleNavForRole('tesoreria').map((l) => l.to);
    expect(paths).toContain('/app/cuadres');
    expect(paths).toContain('/app/gastos');
    expect(paths).toContain('/app/reportes');
    expect(paths).not.toContain('/app/bajas');
    expect(paths).not.toContain('/app/admin');
  });

  it('cajero no ve bajas, productos ni admin', () => {
    const paths = visibleNavForRole('cajero').map((l) => l.to);
    expect(paths).toEqual(['/app', '/app/cuadres', '/app/gastos', '/app/notificaciones']);
  });

  it('ingeniera ve bajas y productos, no cuadres', () => {
    const paths = visibleNavForRole('ingeniera').map((l) => l.to);
    expect(paths).toContain('/app/bajas');
    expect(paths).toContain('/app/productos');
    expect(paths).not.toContain('/app/cuadres');
  });

  it('el módulo del servidor solo aparece para el superadmin', () => {
    expect(canAccessPath('superadmin', '/app/sistema')).toBe(true);
    expect(canAccessPath('tesoreria', '/app/sistema')).toBe(false);
    expect(canAccessPath('gerencia', '/app/sistema')).toBe(false);
    expect(visibleNavForRole('superadmin').some((link) => link.to === '/app/sistema')).toBe(true);
    expect(visibleNavForRole('tesoreria').some((link) => link.to === '/app/sistema')).toBe(false);
  });

  it('superadmin ve todas las entradas de navegación', () => {
    const paths = visibleNavForRole('superadmin').map((l) => l.to);
    const navPaths = ROUTE_ACCESS.filter((r) => r.nav).map((r) => r.path);
    expect(paths.sort()).toEqual([...navPaths].sort());
  });

  it('cada rol autenticado ve al menos Inicio y Notificaciones', () => {
    for (const role of ALL) {
      const paths = visibleNavForRole(role).map((l) => l.to);
      expect(paths).toContain('/app');
      expect(paths).toContain('/app/notificaciones');
    }
  });
});
