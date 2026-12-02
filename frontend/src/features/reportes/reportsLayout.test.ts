import { describe, expect, it } from 'vitest';
import {
  filterSavedReports,
  lastReportWhen,
  reportChecklist,
  reportChips,
  reportKind,
  screenReportTab,
  reportsThisMonth,
  reportTitle,
  type SavedReportRow,
} from './reportsLayout';

const files: SavedReportRow[] = [
  {
    id: '1',
    kind: 'expenses',
    title: 'Gastos',
    from_date: '2026-09-30',
    to_date: '2026-09-30',
    branch: '',
    shift: '',
    created_at: '2026-10-01T14:38:00.000Z',
  },
  {
    id: '2',
    kind: 'epico_conciliation',
    title: 'Conciliación',
    from_date: '2026-11-01',
    to_date: '2026-11-30',
    branch: '',
    shift: '',
    created_at: '2026-09-28T20:00:00.000Z',
  },
];

describe('pantalla de reportes', () => {
  it('cuenta los PDF del mes de Bogotá y deja el más reciente', () => {
    expect(reportsThisMonth(files, '2026-10-05')).toBe(1);
    expect(reportTitle(files[0]!)).toBe('Gastos · 2026-09-30');
    expect(reportTitle(files[1]!)).toBe('Conciliación Epico · 2026-11-01 – 2026-11-30');
    expect(lastReportWhen(files[0]!.created_at, '2026-10-01')).toMatch(/hoy 9:38/);
  });

  it('arma chips y tabs visibles', () => {
    expect(reportChips(files[0]!, (id) => id)).toEqual(['Gastos', 'Todas las sedes']);
    expect(reportChips(files[1]!, (id) => id)).toEqual(['Conciliación', 'Todas las sedes']);
    expect(reportChecklist('gastos')).toContain('Foto de cada comprobante');
    expect(reportChecklist('conciliacion')).toContain('Venta del sistema (cuadres confirmados) vs Epico');
    expect(reportKind('conciliacion')).toBe('epico_conciliation');
    expect(screenReportTab('conciliacion')).toBe('conciliacion');
    expect(screenReportTab('ventas')).toBe('gastos');
    expect(screenReportTab(null)).toBe('gastos');
  });

  it('busca por sede o fecha', () => {
    const name = (id: string) => id;
    expect(filterSavedReports(files, '2026-11-01', name).map((file) => file.id)).toEqual(['2']);
    expect(filterSavedReports(files, 'gastos', name).map((file) => file.id)).toEqual(['1']);
    expect(filterSavedReports(files, '   ', name)).toHaveLength(2);
  });
});
