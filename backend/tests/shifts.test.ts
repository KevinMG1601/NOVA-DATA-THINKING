import { describe, expect, it } from 'vitest';
import { cashShiftConflict, expenseBlockedByCash, expenseMatchesCashShift, sumNegativeDifferences } from '../src/shared/shifts.js';

describe('cashShiftConflict', () => {
  it('bloquea todo el día si ya hay cualquier jornada', () => {
    expect(cashShiftConflict(['Mañana'], 'Todo el día')).toMatch(/Todo el día/);
  });

  it('bloquea mañana si ya existe todo el día', () => {
    expect(cashShiftConflict(['Todo el día'], 'Noche')).toMatch(/todo el día/i);
  });

  it('permite mañana y noche juntas', () => {
    expect(cashShiftConflict(['Mañana'], 'Noche')).toBeNull();
  });
});

describe('expenseMatchesCashShift', () => {
  it('todo el día toma gastos de mañana y noche', () => {
    expect(expenseMatchesCashShift('Mañana', 'Todo el día')).toBe(true);
    expect(expenseMatchesCashShift('Noche', 'Todo el día')).toBe(true);
  });
});

describe('expenseBlockedByCash', () => {
  it('no deja gastar si ya hay cuadre de esa jornada o de todo el día', () => {
    expect(expenseBlockedByCash(['Mañana'], 'Mañana')).toMatch(/jornada/);
    expect(expenseBlockedByCash(['Todo el día'], 'Noche')).toMatch(/todo el día/);
    expect(expenseBlockedByCash(['Mañana'], 'Noche')).toBeNull();
  });
});

describe('sumNegativeDifferences', () => {
  it('solo suma faltantes', () => {
    expect(sumNegativeDifferences([1700, -5000, 0, -200])).toBe(-5200);
  });
});
