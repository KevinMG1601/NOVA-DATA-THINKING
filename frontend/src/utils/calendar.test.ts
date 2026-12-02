import { describe, expect, it } from 'vitest';
import { addMonths, formatDisplayDate, monthGrid, monthKey, monthTitle, parseDisplayDate } from './calendar';

describe('calendario', () => {
  it('avanza y retrocede meses cruzando de año', () => {
    expect(addMonths('2026-10', 1)).toBe('2026-11');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(monthKey('2026-10-21')).toBe('2026-10');
  });

  it('titula el mes en español', () => {
    expect(monthTitle('2026-10')).toBe('octubre 2026');
    expect(monthTitle('2026-03')).toBe('marzo 2026');
  });

  it('arma seis semanas que empiezan en lunes', () => {
    const grid = monthGrid('2026-10');
    expect(grid).toHaveLength(42);
    // el 1 de octubre de 2026 es jueves, así que la grilla abre el lunes 28 de septiembre
    expect(grid[0]).toEqual({ date: '2026-09-28', inMonth: false });
    expect(grid[3]).toEqual({ date: '2026-10-01', inMonth: true });
    expect(grid.filter((cell) => cell.inMonth)).toHaveLength(31);
  });

  it('un mes que empieza en lunes no deja días antes', () => {
    // 1 de junio de 2026 es lunes
    const grid = monthGrid('2026-06');
    expect(grid[0]).toEqual({ date: '2026-06-01', inMonth: true });
  });

  it('formatea y lee fechas dd/mm/aaaa', () => {
    expect(formatDisplayDate('2026-10-21')).toBe('21/10/2026');
    expect(formatDisplayDate('')).toBe('');
    expect(parseDisplayDate('21/10/2026')).toBe('2026-10-21');
    expect(parseDisplayDate('29/02/2028')).toBe('2028-02-29');
  });

  it('rechaza fechas que no existen o están incompletas', () => {
    expect(parseDisplayDate('31/02/2026')).toBeNull();
    expect(parseDisplayDate('21/10/26')).toBeNull();
    expect(parseDisplayDate('2026-10-21')).toBeNull();
    expect(parseDisplayDate('')).toBeNull();
  });
});
