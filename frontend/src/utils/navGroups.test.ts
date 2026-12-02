import { describe, expect, it } from 'vitest';
import { arrangeNav } from './navGroups';
import { visibleNavForRole } from './routeAccess';

describe('grupos del menú', () => {
  it('junta cuadres con gastos, bajas con productos y configuración con servidor', () => {
    const entries = arrangeNav(visibleNavForRole('superadmin'));
    expect(entries.map((entry) => entry.kind === 'group' ? entry.label : entry.link.label)).toEqual([
      'Inicio',
      'Cuadres',
      'Bajas',
      'Reportes',
      'Venta comparativa',
      'Configuración',
      'Notificaciones',
    ]);
    const caja = entries.find((entry) => entry.kind === 'group' && entry.id === 'caja');
    const bajas = entries.find((entry) => entry.kind === 'group' && entry.id === 'bajas');
    const config = entries.find((entry) => entry.kind === 'group' && entry.id === 'config');
    expect(caja?.kind === 'group' && caja.links.map((link) => link.label)).toEqual(['Cuadres de caja', 'Gastos de caja']);
    expect(bajas?.kind === 'group' && bajas.links.map((link) => link.label)).toEqual(['Bajas', 'Productos']);
    expect(config?.kind === 'group' && config.links.map((link) => link.label)).toEqual(['Configuración', 'Servidor', 'Integración Epico']);
  });

  it('deja suelta la entrada cuando el rol solo ve una del grupo', () => {
    const jefe = arrangeNav(visibleNavForRole('jefe'));
    expect(jefe.some((entry) => entry.kind === 'group')).toBe(false);
    expect(jefe.some((entry) => entry.kind === 'link' && entry.link.to === '/app/bajas')).toBe(true);
  });
});
