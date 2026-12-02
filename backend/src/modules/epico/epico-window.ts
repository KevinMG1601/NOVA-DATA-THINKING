/**
 * Calcula la ventana de tiempo (hora local de la sede) para traer la venta de
 * Epico de un arqueo. Lógica pura y sin dependencias, para poder probarla.
 *
 * Reglas (confirmadas con el negocio):
 *  - Arqueo único de todo el día: [apertura → cierre nocturno del día siguiente]
 *    (p. ej. 08:00 → 02:00 del otro día).
 *  - Primer arqueo del día: [apertura → hora de cierre DECLARADA por el cajero].
 *    Se usa la hora declarada, no la de envío (a veces suben el cuadre más tarde).
 *  - Segundo arqueo (cierre de caja): [hora final del arqueo 1 → 02:00 del
 *    día siguiente]. No usa la hora declarada ni la de envío del cierre.
 */

export interface WindowInput {
  /** Fecha de negocio 'YYYY-MM-DD'. */
  date: string;
  /** Arqueo único de todo el día. */
  allDay: boolean;
  /** 1 = primer arqueo, 2 = segundo. Ignorado si allDay. */
  sequence: number;
  /** Hora de apertura 'HH:mm' (default 08:00). */
  openingTime: string;
  /** Hora de cierre nocturno del día siguiente 'HH:mm' (default 02:00). */
  nightCloseTime: string;
  /** Hora de cierre declarada por el cajero 'HH:mm'. Obligatoria en el primer arqueo. */
  declaredClose?: string | null;
  /** Cierre del primer arqueo 'HH:mm' (inicio del segundo). */
  prevClose?: string | null;
  /** Hora de envío 'HH:mm' (respaldo de cierre para el segundo arqueo). */
  sendTime?: string | null;
}

export interface TimeWindow {
  from: string; // 'YYYY-MM-DDTHH:mm:00'
  to: string;
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

function assertTime(label: string, value: string | null | undefined): string {
  if (!value || !HHMM.test(value)) {
    throw new Error(`${label} inválida (se espera HH:mm).`);
  }
  return value;
}

function nextDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
}

function at(date: string, hhmm: string): string {
  return `${date}T${hhmm}:00`;
}

/** Un segundo después, para que la cuenta exacta del cierre del arqueo 1 se quede en el 1. */
function justAfter(date: string, hhmm: string): string {
  return `${date}T${hhmm}:01`;
}

export function epicoWindow(input: WindowInput): TimeWindow {
  const opening = assertTime('Hora de apertura', input.openingTime);

  if (input.allDay) {
    const nightClose = assertTime('Hora de cierre nocturno', input.nightCloseTime);
    return { from: at(input.date, opening), to: at(nextDay(input.date), nightClose) };
  }

  if (input.sequence <= 1) {
    const close = assertTime('Hora de cierre del primer arqueo', input.declaredClose);
    return { from: at(input.date, opening), to: at(input.date, close) };
  }

  // El cierre empieza un segundo después: la cuenta de las 17:00:00 se queda en el arqueo 1.
  const start = assertTime('Cierre del primer arqueo', input.prevClose);
  const startDate = start < opening ? nextDay(input.date) : input.date;
  return { from: justAfter(startDate, start), to: at(nextDay(input.date), '02:00') };
}
