import { ensure } from './errors.js';

export function nowIso(): string {
  return new Date().toISOString();
}

const BUSINESS_DAY_CUTOFF_HOUR = 6;

function bogotaParts(now: Date): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const hour = Number(pick('hour'));
  return {
    date: `${pick('year')}-${pick('month')}-${pick('day')}`,
    hour: hour === 24 ? 0 : hour,
  };
}

export function calendarDayBogota(now = new Date()): string {
  return bogotaParts(now).date;
}

/** Minutos desde las 6:00 a. m.: 01:00 queda después de 22:00 en el mismo día operativo. */
export function businessMinute(hhmm: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
  ensure(match, 'Hora inválida.');
  const hour = Number(match?.[1]);
  const minute = Number(match?.[2]);
  ensure(hour < 24 && minute < 60, 'Hora inválida.');
  return (hour * 60 + minute - BUSINESS_DAY_CUTOFF_HOUR * 60 + 24 * 60) % (24 * 60);
}

/** El cierre es posterior al arqueo anterior dentro del día operativo. */
export function isLaterBusinessTime(previous: string, next: string): boolean {
  return businessMinute(next) > businessMinute(previous);
}

export function nowTimeBogota(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '00';
  const hour = pick('hour') === '24' ? '00' : pick('hour');
  return `${hour}:${pick('minute').padStart(2, '0')}`;
}

export function businessDayBogota(now = new Date()): string {
  const { date, hour } = bogotaParts(now);
  if (hour >= BUSINESS_DAY_CUTOFF_HOUR) return date;
  const [year, month, day] = date.split('-').map(Number);
  const previous = new Date(Date.UTC(year || 0, (month || 1) - 1, day || 1));
  previous.setUTCDate(previous.getUTCDate() - 1);
  return previous.toISOString().slice(0, 10);
}

/** Si el envío trae el día de calendario antes de las 6:00 a. m., queda en el día anterior. */
export function snapCashBusinessDate(requested: string, now = new Date()): string {
  const calendar = calendarDayBogota(now);
  const business = businessDayBogota(now);
  if (requested === calendar && business !== calendar) return business;
  return requested;
}

export function validDate(value: unknown): string {
  ensure(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'Fecha inválida.');
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  ensure(
    parsed.getUTCFullYear() === year && parsed.getUTCMonth() === (month ?? 1) - 1 && parsed.getUTCDate() === day,
    'Fecha inválida.',
  );
  return value;
}

export function text(value: unknown, label: string, limit = 1000): string {
  ensure(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= limit, `${label}: escribe un valor válido (máximo ${limit} caracteres).`);
  return value.trim();
}

export function hexId(): string {
  return crypto.randomUUID().replaceAll('-', '');
}

export function dateBounds(from?: string, to?: string): { gte?: string; lte?: string } | undefined {
  if (!from && !to) return undefined;
  return {
    ...(from ? { gte: from } : {}),
    ...(to ? { lte: to } : {}),
  };
}
