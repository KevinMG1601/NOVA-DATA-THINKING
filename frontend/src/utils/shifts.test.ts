import { describe, expect, it } from 'vitest';
import { cashShiftConflict, expenseMatchesCashShift } from './shifts';

describe('cashShiftConflict', () => {
  it('todo el día exige el día libre', () => {
    expect(cashShiftConflict(['Mañana'], 'Todo el día')).toBe(true);
    expect(cashShiftConflict([], 'Todo el día')).toBe(false);
    expect(cashShiftConflict(['Todo el día'], 'Noche')).toBe(true);
    expect(cashShiftConflict(['Mañana'], 'Noche')).toBe(false);
  });
});

describe('expenseMatchesCashShift', () => {
  it('todo el día toma mañana y noche', () => {
    expect(expenseMatchesCashShift('Mañana', 'Todo el día')).toBe(true);
    expect(expenseMatchesCashShift('Noche', 'Mañana')).toBe(false);
  });
});
