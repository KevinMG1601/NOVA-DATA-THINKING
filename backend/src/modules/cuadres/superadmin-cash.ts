import { ensure } from '../../shared/errors.js';
import { CASH_CANCELLED, CASH_CASHIER_CORRECTION, CASH_CONFIRMED, CASH_CORRECTIONS_PENDING, CASH_REVIEWED } from '../../shared/types.js';

/** Ni el superadmin cambia dinero de un cuadre confirmado: primero revierte la confirmación. */
export function ensureMoneyEditable(status: string): void {
  ensure(status !== CASH_CONFIRMED, 'El cuadre ya está confirmado. Revierte la confirmación antes de cambiar valores.', 409, 'CONFLICT');
  ensure(status !== CASH_CANCELLED, 'El cuadre está anulado.', 409, 'CONFLICT');
}

/** Un cuadre confirmado vuelve a la cola de tesorería. */
export function revertConfirmedStatus(status: string): typeof CASH_REVIEWED {
  ensure(status === CASH_CONFIRMED, 'Solo puedes revertir un cuadre confirmado por tesorería.', 409, 'CONFLICT');
  return CASH_REVIEWED;
}

/**
 * El superadmin puede cambiar la fecha en cualquier estado.
 * El resto de correcciones sigue limitado al estado del cuadre.
 */
export function cashEditGate(input: {
  role: string;
  status: string;
  fields: string[];
  inAdminQueue: boolean;
  inTreasuryQueue?: boolean;
}): void {
  const dateOnly = input.fields.length > 0 && input.fields.every((field) => field === 'date');
  if (input.role === 'superadmin' && dateOnly) return;
  ensure(input.status !== CASH_CANCELLED, 'En un cuadre anulado solo puedes cambiar la fecha.', 409, 'CONFLICT');
  if (input.status === CASH_CONFIRMED) {
    ensure(false, 'En un cuadre confirmado solo puedes cambiar la fecha.', 409, 'CONFLICT');
  }
  if (input.status === CASH_CASHIER_CORRECTION || input.status === CASH_CORRECTIONS_PENDING) {
    ensure(false, 'Esta corrección la responde quien la tiene asignada.', 409, 'CONFLICT');
  }
  if (input.fields.includes('date')) {
    ensure(false, 'Solo el administrador del sistema puede cambiar la fecha.', 409, 'CONFLICT');
  }
  if (input.role === 'tesoreria') {
    ensure(input.inTreasuryQueue === true, 'Tesorería solo corrige durante su revisión.', 409, 'CONFLICT');
    return;
  }
  if (input.role === 'administrador') {
    ensure(input.inAdminQueue, 'El administrador solo corrige durante su revisión.', 409, 'CONFLICT');
    return;
  }
  ensure(input.inAdminQueue || input.role === 'superadmin', 'El administrador solo corrige durante su revisión.', 409, 'CONFLICT');
}
