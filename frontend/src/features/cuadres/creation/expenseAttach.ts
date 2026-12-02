import { expenseMatchesCashShift } from '@/utils/shifts';

export interface ExpenseAttachTarget {
  branch: string;
  date: string;
  shift: string;
  cashierId: string;
  closingDay: boolean;
  /** El superadmin puede adjuntar un gasto de otro cajero. */
  anyCashier?: boolean;
}

export interface ExpenseAttachItem {
  branch: string;
  date: string;
  shift: string;
  cashier: string;
  cash_id?: string | null;
}

export interface ExpenseAttachNames {
  branch: (id: string) => string;
  cashier: (id: string) => string;
}

/** null cuando el gasto se puede marcar en este cuadre. */
export function expenseAttachNote(
  expense: ExpenseAttachItem,
  cuadre: ExpenseAttachTarget,
  names: ExpenseAttachNames,
): string | null {
  if (expense.cash_id) return 'Ya está en un cuadre. No se puede volver a adjuntar.';
  const why: string[] = [];
  if (expense.branch !== cuadre.branch) {
    why.push(`Está en ${names.branch(expense.branch)} y este cuadre es de ${names.branch(cuadre.branch)}.`);
  }
  if (expense.date !== cuadre.date) {
    why.push(`Es del ${expense.date} y este cuadre es del ${cuadre.date}.`);
  }
  if (!cuadre.cashierId) why.push('Falta elegir el cajero de este cuadre.');
  else if (!cuadre.anyCashier && expense.cashier !== cuadre.cashierId) {
    why.push(`Es de ${names.cashier(expense.cashier)} y este cuadre es de ${names.cashier(cuadre.cashierId)}.`);
  } else if (!cuadre.closingDay && !expenseMatchesCashShift(expense.shift, cuadre.shift)) {
    why.push(`Es de la jornada ${expense.shift} y este cuadre es ${cuadre.shift}.`);
  }
  if (!why.length) return null;
  return why.join(' ');
}
