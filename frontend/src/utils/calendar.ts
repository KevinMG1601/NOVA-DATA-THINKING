import { addDays, weekdayIndex } from '@/utils/periods';

export const WEEKDAY_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const MONTH_NAMES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** `YYYY-MM` de una fecha `YYYY-MM-DD`. */
export function monthKey(date: string): string {
  return date.slice(0, 7);
}

export function addMonths(key: string, delta: number): string {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(5, 7)) - 1 + delta;
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
}

export function monthTitle(key: string): string {
  const month = Number(key.slice(5, 7));
  return `${MONTH_NAMES[month - 1] ?? ''} ${key.slice(0, 4)}`;
}

/** Seis semanas (42 días) que cubren el mes, empezando en lunes. */
export function monthGrid(key: string): Array<{ date: string; inMonth: boolean }> {
  const first = `${key}-01`;
  const start = addDays(first, -weekdayIndex(first));
  return Array.from({ length: 42 }, (_, index) => {
    const date = addDays(start, index);
    return { date, inMonth: monthKey(date) === key };
  });
}

/** `2026-10-21` → `21/10/2026`. */
export function formatDisplayDate(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

/** `21/10/2026` → `2026-10-21`; devuelve `null` si no es una fecha real. */
export function parseDisplayDate(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  const check = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}
