export function todayBogota(now = new Date()): string {
  return calendarDayBogota(now);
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

/** Antes de las 6:00 a. m. el cuadre sigue en el día anterior. */
export function businessDayBogota(now = new Date()): string {
  const { date, hour } = bogotaParts(now);
  if (hour >= BUSINESS_DAY_CUTOFF_HOUR) return date;
  const [year, month, day] = date.split('-').map(Number);
  const previous = new Date(Date.UTC(year || 0, (month || 1) - 1, day || 1));
  previous.setUTCDate(previous.getUTCDate() - 1);
  return previous.toISOString().slice(0, 10);
}

function partsOf(date: string): [number, number, number] {
  const [year, month, day] = date.split('-').map(Number);
  return [year || 0, month || 1, day || 1];
}

export function isoWeekFromDate(date = todayBogota()): string {
  const [year, month, day] = partsOf(date);
  const utc = new Date(Date.UTC(year, month - 1, day));
  const weekday = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function rangeFromIsoWeek(weekValue: string): { from: string; to: string } {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekValue);
  if (!match) return { from: '', to: '' };
  const year = Number(match[1]);
  const week = Number(match[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const weekday = jan4.getUTCDay() || 7;
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - weekday + 1 + (week - 1) * 7);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return {
    from: monday.toISOString().slice(0, 10),
    to: sunday.toISOString().slice(0, 10),
  };
}

export function shiftIsoWeek(weekValue: string, delta: number): string {
  const { from } = rangeFromIsoWeek(weekValue);
  if (!from) return weekValue;
  const [year, month, day] = partsOf(from);
  const next = new Date(Date.UTC(year, month - 1, day + delta * 7));
  return isoWeekFromDate(next.toISOString().slice(0, 10));
}

export function monthRange(date = todayBogota()): { from: string; to: string } {
  const [year, month] = partsOf(date);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    from: `${year}-${String(month).padStart(2, '0')}-01`,
    to: `${year}-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`,
  };
}

/** El mismo día del año anterior. El 29 de febrero cae en el 28 si ese año no es bisiesto. */
export function sameDayLastYear(iso: string): string {
  const [year, month, day] = partsOf(iso);
  const previous = year - 1;
  const last = new Date(Date.UTC(previous, month, 0)).getUTCDate();
  const safeDay = Math.min(day, last);
  return `${previous}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function utcCalendarDate(iso: string): Date {
  const [year, month, day] = partsOf(iso);
  return new Date(Date.UTC(year, month - 1, day));
}

/** Día de la semana en español, p. ej. `lunes`. */
export function weekdayName(iso: string): string {
  return new Intl.DateTimeFormat('es-CO', { weekday: 'long', timeZone: 'UTC' }).format(utcCalendarDate(iso));
}

/** Fecha de negocio con día, p. ej. `lunes, 1 de dic de 2026`. */
export function formatBusinessDay(iso: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcCalendarDate(iso));
}

export function eachDay(from: string, to: string): string[] {
  if (!from || !to || from > to) return [];
  const days: string[] = [];
  const [year, month, day] = partsOf(from);
  const end = partsOf(to);
  const cursor = new Date(Date.UTC(year, month - 1, day));
  const last = new Date(Date.UTC(end[0], end[1] - 1, end[2]));
  while (cursor <= last) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export function formatDateRange(from: string, to: string): string {
  if (!from && !to) return 'Todo el período';
  const format = (value: string) =>
    new Date(`${value}T12:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
  if (from && to) return `${format(from)} – ${format(to)}`;
  if (from) return `Desde ${format(from)}`;
  return `Hasta ${format(to)}`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('es-CO', {
    timeZone: 'America/Bogota',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return formatDateTime(iso);
  const minutes = Math.round((Date.now() - then) / 60000);
  if (minutes < 1) return 'Hace un momento';
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `Hace ${days} d`;
  return formatDateTime(iso);
}

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Bogota',
  });
}

export function formatRelativeWithDate(iso: string): string {
  return `${formatRelative(iso)} · ${formatShortDate(iso)}`;
}
