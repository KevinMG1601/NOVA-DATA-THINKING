import { describe, expect, it } from 'vitest';
import { businessDayBogota, eachDay, formatBusinessDay, formatDateRange, formatRelative, formatTime, isoWeekFromDate, monthRange, rangeFromIsoWeek, sameDayLastYear, shiftIsoWeek, weekdayName } from './dates';

describe('día de operación del cuadre', () => {
  it('antes de las 6:00 a. m. se queda en el día anterior', () => {
    expect(businessDayBogota(new Date('2026-11-24T05:30:00.000Z'))).toBe('2026-11-23');
    expect(businessDayBogota(new Date('2026-11-24T10:59:00.000Z'))).toBe('2026-11-23');
  });

  it('desde las 6:00 a. m. usa el día de calendario', () => {
    expect(businessDayBogota(new Date('2026-11-24T11:00:00.000Z'))).toBe('2026-11-24');
    expect(businessDayBogota(new Date('2026-11-24T18:00:00.000Z'))).toBe('2026-11-24');
  });
});

describe('semanas ISO', () => {
  it('calcula la semana y el lunes a domingo', () => {
    expect(isoWeekFromDate('2026-09-11')).toBe('2026-W37');
    expect(rangeFromIsoWeek('2026-W37')).toEqual({ from: '2026-09-07', to: '2026-09-13' });
    expect(shiftIsoWeek('2026-W37', -1)).toBe('2026-W36');
  });

  it('describe el rango elegido', () => {
    expect(formatDateRange('2026-09-07', '2026-09-13')).toMatch(/7.*sep.*13.*sep/i);
    expect(formatDateRange('', '')).toBe('Todo el período');
    expect(formatDateRange('2026-09-07', '')).toMatch(/^Desde /);
    expect(formatDateRange('', '2026-09-13')).toMatch(/^Hasta /);
  });

  it('rechaza una semana mal formada y cruza el cambio de año', () => {
    expect(rangeFromIsoWeek('septiembre')).toEqual({ from: '', to: '' });
    expect(shiftIsoWeek('septiembre', 1)).toBe('septiembre');
    const previous = shiftIsoWeek('2026-W01', -1);
    const range = rangeFromIsoWeek(previous);
    expect(isoWeekFromDate(range.from)).toBe(previous);
    expect(range.to < rangeFromIsoWeek('2026-W01').from).toBe(true);
  });

  it('arma el mes completo y no inventa días si el rango está al revés', () => {
    expect(monthRange('2026-02-11')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthRange('2024-02-11')).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(eachDay('2026-09-10', '2026-09-09')).toEqual([]);
    expect(eachDay('', '2026-09-09')).toEqual([]);
  });
});

describe('mismo día del año pasado', () => {
  it('resta un año y el 29 de febrero cae en el 28', () => {
    expect(sameDayLastYear('2026-11-30')).toBe('2025-11-30');
    expect(sameDayLastYear('2024-02-29')).toBe('2023-02-28');
    expect(sameDayLastYear('2025-02-28')).toBe('2024-02-28');
  });
});

describe('día de la semana de una fecha de negocio', () => {
  it('nombra el día y la fecha completa en español', () => {
    expect(weekdayName('2026-12-01')).toBe('martes');
    expect(weekdayName('2025-12-01')).toBe('lunes');
    expect(formatBusinessDay('2026-12-01')).toMatch(/^martes,/);
    expect(formatBusinessDay('2026-12-01')).toContain('2026');
  });
});

describe('formatRelative', () => {
  it('describe tiempos recientes', () => {
    expect(formatRelative(new Date().toISOString())).toBe('Hace un momento');
    expect(formatRelative(new Date(Date.now() - 5 * 60_000).toISOString())).toBe('Hace 5 min');
    expect(formatRelative(new Date(Date.now() - 3 * 60 * 60_000).toISOString())).toBe('Hace 3 h');
    expect(formatRelative(new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString())).toBe('Hace 2 d');
  });

  it('muestra la hora de Bogotá con a. m. o p. m.', () => {
    expect(formatTime('2026-09-25T13:42:00.000Z')).toMatch(/8:42.*a\.?\s*m/i);
    expect(formatTime('2026-09-25T18:42:00.000Z')).toMatch(/1:42.*p\.?\s*m/i);
    expect(formatTime('no-es-fecha')).toBe('');
  });

  it('no muestra fecha si el valor no es válido', () => {
    expect(formatRelative('no-es-fecha')).toBe('');
  });
});
