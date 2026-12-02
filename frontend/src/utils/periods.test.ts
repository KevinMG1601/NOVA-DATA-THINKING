import { describe, expect, it } from 'vitest';
import { activePreset, currentMonthFilters, presetRange } from './periods';

describe('periodos de filtro', () => {
  it('el mes vigente va del día 1 al último día del mes', () => {
    expect(currentMonthFilters('2026-10-21')).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(currentMonthFilters('2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });

  it('calcula hoy, ayer y los últimos 7 días', () => {
    expect(presetRange('today', '2026-10-21')).toEqual({ from: '2026-10-21', to: '2026-10-21' });
    expect(presetRange('yesterday', '2026-10-01')).toEqual({ from: '2026-09-30', to: '2026-09-30' });
    expect(presetRange('last7', '2026-10-03')).toEqual({ from: '2026-09-27', to: '2026-10-03' });
  });

  it('calcula el mes anterior cruzando de año', () => {
    expect(presetRange('prevMonth', '2026-10-21')).toEqual({ from: '2026-09-01', to: '2026-09-30' });
    expect(presetRange('prevMonth', '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });

  it('calcula el año y "todo"', () => {
    expect(presetRange('year', '2026-10-21')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(presetRange('prevYear', '2026-10-21')).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(presetRange('all', '2026-10-21')).toEqual({ from: '', to: '' });
  });

  it('las semanas van de lunes a domingo', () => {
    // 21/10/2026 es miércoles
    expect(presetRange('week', '2026-10-21')).toEqual({ from: '2026-10-19', to: '2026-10-25' });
    expect(presetRange('prevWeek', '2026-10-21')).toEqual({ from: '2026-10-12', to: '2026-10-18' });
    expect(presetRange('week', '2026-10-25')).toEqual({ from: '2026-10-19', to: '2026-10-25' });
    expect(presetRange('week', '2026-10-26')).toEqual({ from: '2026-10-26', to: '2026-11-01' });
  });

  it('calcula los últimos 30 días contando hoy', () => {
    expect(presetRange('last30', '2026-10-21')).toEqual({ from: '2026-09-22', to: '2026-10-21' });
  });

  it('reconoce el atajo activo según las fechas', () => {
    expect(activePreset('2026-10-01', '2026-10-31', '2026-10-21')).toBe('month');
    expect(activePreset('2026-10-21', '2026-10-21', '2026-10-21')).toBe('today');
    expect(activePreset('', '', '2026-10-21')).toBe('all');
    expect(activePreset('2026-10-05', '2026-10-09', '2026-10-21')).toBe('');
  });
});
