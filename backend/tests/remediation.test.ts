import { describe, expect, it } from 'vitest';
import { csvSafe } from '../src/modules/bajas/baja.service.js';
import { dateBounds } from '../src/shared/dates.js';
import { CASH_CANCELLED, CASH_CASHIER_CORRECTION, CASH_CREATED, CASH_STATUSES } from '../src/shared/types.js';

describe('dateBounds', () => {
  it('conserva el límite inferior y el superior a la vez', () => {
    expect(dateBounds('2026-09-01', '2026-09-30')).toEqual({ gte: '2026-09-01', lte: '2026-09-30' });
  });

  it('acepta un solo extremo', () => {
    expect(dateBounds('2026-09-01', undefined)).toEqual({ gte: '2026-09-01' });
    expect(dateBounds(undefined, '2026-09-30')).toEqual({ lte: '2026-09-30' });
    expect(dateBounds()).toBeUndefined();
  });
});

describe('csvSafe', () => {
  it('entrecomilla comas, comillas y saltos de línea', () => {
    expect(csvSafe('Ana, Pérez')).toBe('"Ana, Pérez"');
    expect(csvSafe('dice "hola"')).toBe('"dice ""hola"""');
    expect(csvSafe('linea\n2')).toBe('"linea\n2"');
  });

  it('neutraliza fórmulas de hoja de cálculo', () => {
    expect(csvSafe('=1+1')).toBe("'=1+1");
    expect(csvSafe('=1,2')).toBe(`"'=1,2"`);
  });
});

describe('estados de override', () => {
  it('acepta los estados reales del cuadre y rechaza texto libre', () => {
    expect(CASH_STATUSES).toContain(CASH_CREATED);
    expect(CASH_STATUSES).toContain(CASH_CASHIER_CORRECTION);
    expect(CASH_STATUSES).toContain(CASH_CANCELLED);
    expect((CASH_STATUSES as readonly string[]).includes('foo')).toBe(false);
    expect((CASH_STATUSES as readonly string[]).includes('')).toBe(false);
  });
});
