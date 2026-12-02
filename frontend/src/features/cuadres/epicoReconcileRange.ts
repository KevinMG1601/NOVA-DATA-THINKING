/** Apertura y cierre nocturno de la sede. El cierre cae al día siguiente. */
export const RECONCILE_OPEN = '08:00';
export const RECONCILE_CLOSE = '02:00';

export function defaultReconcileTimes(): { from: string; to: string } {
  return { from: RECONCILE_OPEN, to: RECONCILE_CLOSE };
}

function clock(value: string | null | undefined, fallback: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec((value ?? '').trim());
  if (!match) return fallback;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return fallback;
  return `${String(hour).padStart(2, '0')}:${match[2]}`;
}

/** Franja de un arqueo. El primero abre a las 08:00; el cierre llega hasta las 02:00 del día siguiente. */
export function arqueoReconcileTimes(index: number, ends: Array<string | null | undefined>): { from: string; to: string } {
  const end = clock(ends[index], RECONCILE_CLOSE);
  if (index <= 0) return { from: RECONCILE_OPEN, to: end };
  return { from: clock(ends[index - 1], RECONCILE_OPEN), to: RECONCILE_CLOSE };
}

function nextDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const cursor = new Date(Date.UTC(year!, month! - 1, day!));
  cursor.setUTCDate(cursor.getUTCDate() + 1);
  return cursor.toISOString().slice(0, 10);
}

/** Si la hora final es anterior a la inicial, el cierre es del día siguiente.
 * exclusiveStart deja fuera el segundo exacto de `from`: esa cuenta se queda en el arqueo anterior. */
export function reconcileInterval(date: string, from: string, to: string, exclusiveStart = false): { from: string; to: string } {
  const endDate = to < from ? nextDay(date) : date;
  return { from: `${date}T${from}:${exclusiveStart ? '01' : '00'}`, to: `${endDate}T${to}:00` };
}

export function franjaLabel(desde?: string, hasta?: string): string {
  if (!desde || !hasta) return '';
  const start = desde.slice(11, 16);
  const end = hasta.slice(11, 16);
  return desde.slice(0, 10) === hasta.slice(0, 10) ? `${start}–${end}` : `${start}–${end} del día siguiente`;
}
