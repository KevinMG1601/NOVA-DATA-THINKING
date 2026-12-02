import { monthRange, todayBogota } from '@/utils/dates';

export type PeriodPresetId =
  | 'today'
  | 'yesterday'
  | 'last7'
  | 'last30'
  | 'week'
  | 'prevWeek'
  | 'month'
  | 'prevMonth'
  | 'year'
  | 'prevYear'
  | 'all';

export const PERIOD_PRESETS: Array<{ id: PeriodPresetId; label: string }> = [
  { id: 'today', label: 'Hoy' },
  { id: 'yesterday', label: 'Ayer' },
  { id: 'last7', label: 'Últimos 7 días' },
  { id: 'last30', label: 'Últimos 30 días' },
  { id: 'week', label: 'Esta semana' },
  { id: 'prevWeek', label: 'Semana pasada' },
  { id: 'month', label: 'Este mes' },
  { id: 'prevMonth', label: 'Mes anterior' },
  { id: 'year', label: 'Este año' },
  { id: 'prevYear', label: 'Año anterior' },
  { id: 'all', label: 'Todo' },
];

export function addDays(date: string, delta: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const next = new Date(Date.UTC(year || 0, (month || 1) - 1, (day || 1) + delta));
  return next.toISOString().slice(0, 10);
}

/** Posición del día en la semana, con el lunes como 0. */
export function weekdayIndex(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(year || 0, (month || 1) - 1, day || 1)).getUTCDay();
  return (weekday + 6) % 7;
}

function weekRange(date: string): { from: string; to: string } {
  const from = addDays(date, -weekdayIndex(date));
  return { from, to: addDays(from, 6) };
}

function yearRange(year: number): { from: string; to: string } {
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

export function presetRange(id: PeriodPresetId, today = todayBogota()): { from: string; to: string } {
  if (id === 'today') return { from: today, to: today };
  if (id === 'yesterday') {
    const day = addDays(today, -1);
    return { from: day, to: day };
  }
  if (id === 'last7') return { from: addDays(today, -6), to: today };
  if (id === 'last30') return { from: addDays(today, -29), to: today };
  if (id === 'week') return weekRange(today);
  if (id === 'prevWeek') return weekRange(addDays(today, -7));
  if (id === 'month') return monthRange(today);
  if (id === 'prevMonth') return monthRange(addDays(`${today.slice(0, 7)}-01`, -1));
  if (id === 'year') return yearRange(Number(today.slice(0, 4)));
  if (id === 'prevYear') return yearRange(Number(today.slice(0, 4)) - 1);
  return { from: '', to: '' };
}

export function activePreset(from: string, to: string, today = todayBogota()): PeriodPresetId | '' {
  const match = PERIOD_PRESETS.find((preset) => {
    const range = presetRange(preset.id, today);
    return range.from === from && range.to === to;
  });
  return match ? match.id : '';
}

/** Rango del mes en curso (hora de Colombia), usado como filtro inicial del inicio. */
export function currentMonthFilters(today = todayBogota()): { from: string; to: string } {
  return presetRange('month', today);
}
