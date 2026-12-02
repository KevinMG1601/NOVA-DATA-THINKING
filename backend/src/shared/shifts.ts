import { ALL_DAY_SHIFT } from './types.js';

export function cashShiftConflict(existingShifts: string[], shift: string): string | null {
  if (shift === ALL_DAY_SHIFT) {
    return existingShifts.length
      ? 'Ya hay un cuadre ese día. Todo el día solo se usa si aún no existe jornada de mañana ni de noche.'
      : null;
  }
  if (existingShifts.includes(shift)) return 'Ya existe un cuadre para este cajero, fecha, jornada y sede.';
  if (existingShifts.includes(ALL_DAY_SHIFT)) return 'Ese día ya tiene un cuadre de todo el día.';
  return null;
}

export function expenseBlockedByCash(existingShifts: string[], expenseShift: string): string | null {
  if (existingShifts.includes(ALL_DAY_SHIFT)) {
    return 'Ya enviaste el cuadre de todo el día. No puedes añadirle gastos.';
  }
  if (existingShifts.includes(expenseShift)) {
    return 'Ya enviaste el cuadre de esta jornada. No puedes añadirle gastos.';
  }
  return null;
}

export function expenseMatchesCashShift(expenseShift: string, cashShift: string): boolean {
  if (cashShift === ALL_DAY_SHIFT) {
    return expenseShift === 'Mañana' || expenseShift === 'Noche' || expenseShift === ALL_DAY_SHIFT;
  }
  return expenseShift === cashShift;
}

export function sumNegativeDifferences(values: Array<number | null | undefined>): number {
  return values.reduce((sum: number, value) => sum + Math.min(value || 0, 0), 0);
}
