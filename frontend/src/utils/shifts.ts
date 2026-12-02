import { ALL_DAY_SHIFT } from '@/types';

export function cashShiftConflict(existingShifts: string[], shift: string): boolean {
  if (shift === ALL_DAY_SHIFT) return existingShifts.length > 0;
  return existingShifts.includes(shift) || existingShifts.includes(ALL_DAY_SHIFT);
}

export function expenseMatchesCashShift(expenseShift: string, cashShift: string): boolean {
  if (cashShift === ALL_DAY_SHIFT) {
    return expenseShift === 'Mañana' || expenseShift === 'Noche' || expenseShift === ALL_DAY_SHIFT;
  }
  return expenseShift === cashShift;
}
