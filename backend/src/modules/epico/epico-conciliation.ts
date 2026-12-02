import type { DbClient } from '../../config/database.js';
import { validDate } from '../../shared/dates.js';
import { AppError, ensure } from '../../shared/errors.js';
import { requireRole } from '../../shared/access.js';
import { CASH_CONFIRMED, type AuthUser } from '../../shared/types.js';
import { parseSalesCategories } from '../cuadres/day-report.math.js';
import { resumen } from './epico.math.js';
import type { EpicoRow } from './epico.client.js';
import { loadEnabledSedes } from './epico.settings.js';
import type { EpicoSede } from './epico.config.js';
import { rowsEntre } from './epico.rows.js';

function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  const [y0, m0, d0] = from.split('-').map(Number);
  const [y1, m1, d1] = to.split('-').map(Number);
  const cursor = new Date(Date.UTC(y0 || 0, (m0 || 1) - 1, d0 || 1));
  const last = new Date(Date.UTC(y1 || 0, (m1 || 1) - 1, d1 || 1));
  while (cursor <= last) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

const VIEW_ROLES = ['gerencia', 'tesoreria', 'superadmin'] as const;

export type CashDayStatus = 'ok' | 'sin_cuadres' | 'sin_confirmados';

export interface CategoryDiff {
  cash_cents: number;
  epico_cents: number;
  diff_cents: number;
}

export interface ConciliationRow {
  date: string;
  branch: string;
  sede: string;
  cash_sales_cents: number;
  epico_sales_cents: number | null;
  diff_cents: number | null;
  categories: {
    efectivo: CategoryDiff;
    datafono: CategoryDiff;
    transferencia: CategoryDiff;
    otros: CategoryDiff;
  };
  categories_incomplete: boolean;
  cash_status: CashDayStatus;
  pending_count: number;
  confirmed_count: number;
  epico_ok: boolean;
  epico_error?: string;
}

export interface ConciliationReport {
  from: string;
  to: string;
  rows: ConciliationRow[];
  totals: {
    cash_sales_cents: number;
    epico_sales_cents: number;
    diff_cents: number;
    days_without_confirmed: number;
    epico_errors: number;
  };
}

function emptyCats(): ConciliationRow['categories'] {
  const zero = (): CategoryDiff => ({ cash_cents: 0, epico_cents: 0, diff_cents: 0 });
  return { efectivo: zero(), datafono: zero(), transferencia: zero(), otros: zero() };
}

function withDiff(cash: number, epico: number): CategoryDiff {
  return { cash_cents: cash, epico_cents: epico, diff_cents: cash - epico };
}

/** Día de negocio de una fila Epico (calendario en America/Bogota). */
export function epicoRowDay(row: EpicoRow): string | null {
  if (!row.fecha) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(row.fecha);
}

export function treasuryCategoryCents(treasurySales: unknown): { buckets: Record<'efectivo' | 'datafono' | 'transferencia' | 'otros', number>; incomplete: boolean } {
  const rows = parseSalesCategories(treasurySales);
  const buckets = { efectivo: 0, datafono: 0, transferencia: 0, otros: 0 };
  if (!rows.length) return { buckets, incomplete: true };
  for (const row of rows) {
    const key = row.name.toLocaleLowerCase('es');
    if (key.includes('efectivo')) buckets.efectivo += row.cents;
    else if (key.includes('dat') || key.includes('tarjeta')) buckets.datafono += row.cents;
    else if (key.includes('transfer')) buckets.transferencia += row.cents;
    else buckets.otros += row.cents;
  }
  return { buckets, incomplete: false };
}

export function buildConciliationRows(input: {
  days: string[];
  sedes: Array<{ branchId: string; nombre: string }>;
  confirmed: Array<{ branch: string; date: string; sales: number | null; treasurySales: unknown }>;
  pending: Array<{ branch: string; date: string }>;
  epicoByBranch: Map<string, { ok: boolean; error?: string; byDay: Map<string, ReturnType<typeof resumen>> }>;
}): ConciliationRow[] {
  const confirmedByKey = new Map<string, typeof input.confirmed>();
  for (const row of input.confirmed) {
    const key = `${row.branch}|${row.date}`;
    const list = confirmedByKey.get(key) ?? [];
    list.push(row);
    confirmedByKey.set(key, list);
  }
  const pendingByKey = new Map<string, number>();
  for (const row of input.pending) {
    const key = `${row.branch}|${row.date}`;
    pendingByKey.set(key, (pendingByKey.get(key) ?? 0) + 1);
  }

  const rows: ConciliationRow[] = [];
  for (const sede of input.sedes) {
    for (const date of input.days) {
      const key = `${sede.branchId}|${date}`;
      const confirmed = confirmedByKey.get(key) ?? [];
      const pendingCount = pendingByKey.get(key) ?? 0;
      let cashSales = 0;
      const cashBuckets = { efectivo: 0, datafono: 0, transferencia: 0, otros: 0 };
      let categoriesIncomplete = confirmed.length === 0;
      for (const item of confirmed) {
        cashSales += Number(item.sales || 0);
        const parsed = treasuryCategoryCents(item.treasurySales);
        if (parsed.incomplete) categoriesIncomplete = true;
        cashBuckets.efectivo += parsed.buckets.efectivo;
        cashBuckets.datafono += parsed.buckets.datafono;
        cashBuckets.transferencia += parsed.buckets.transferencia;
        cashBuckets.otros += parsed.buckets.otros;
      }
      const cashStatus: CashDayStatus = confirmed.length
        ? 'ok'
        : pendingCount > 0
          ? 'sin_confirmados'
          : 'sin_cuadres';

      const epico = input.epicoByBranch.get(sede.branchId);
      const dayEpico = epico?.byDay.get(date);
      const epicoOk = Boolean(epico?.ok && dayEpico);
      const epicoSales = dayEpico ? dayEpico.total_cents : null;
      const cats = emptyCats();
      if (dayEpico) {
        cats.efectivo = withDiff(cashBuckets.efectivo, dayEpico.efectivo_cents);
        cats.datafono = withDiff(cashBuckets.datafono, dayEpico.datafono_cents);
        cats.transferencia = withDiff(cashBuckets.transferencia, dayEpico.transferencia_cents);
        cats.otros = withDiff(cashBuckets.otros, dayEpico.otros_cents);
      } else {
        cats.efectivo = withDiff(cashBuckets.efectivo, 0);
        cats.datafono = withDiff(cashBuckets.datafono, 0);
        cats.transferencia = withDiff(cashBuckets.transferencia, 0);
        cats.otros = withDiff(cashBuckets.otros, 0);
      }

      rows.push({
        date,
        branch: sede.branchId,
        sede: sede.nombre,
        cash_sales_cents: cashSales,
        epico_sales_cents: epicoOk ? epicoSales : null,
        diff_cents: epicoOk && epicoSales != null ? cashSales - epicoSales : null,
        categories: cats,
        categories_incomplete: categoriesIncomplete,
        cash_status: cashStatus,
        pending_count: pendingCount,
        confirmed_count: confirmed.length,
        epico_ok: epicoOk,
        ...(epico?.error && !epicoOk ? { epico_error: epico.error } : {}),
      });
    }
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.sede.localeCompare(b.sede, 'es'));
  return rows;
}

export function conciliationTotals(rows: ConciliationRow[]): ConciliationReport['totals'] {
  let cash = 0;
  let epico = 0;
  let without = 0;
  let errors = 0;
  for (const row of rows) {
    cash += row.cash_sales_cents;
    if (row.epico_sales_cents != null) epico += row.epico_sales_cents;
    if (row.cash_status !== 'ok') without += 1;
    if (!row.epico_ok) errors += 1;
  }
  return {
    cash_sales_cents: cash,
    epico_sales_cents: epico,
    diff_cents: cash - epico,
    days_without_confirmed: without,
    epico_errors: errors,
  };
}

async function loadEpicoByBranch(sedes: EpicoSede[], from: string, to: string) {
  const out = new Map<string, { ok: boolean; error?: string; byDay: Map<string, ReturnType<typeof resumen>> }>();
  await Promise.all(sedes.map(async (sede) => {
    const byDay = new Map<string, ReturnType<typeof resumen>>();
    try {
      const desde = new Date(`${from}T00:00:00`);
      const hasta = new Date(`${to}T23:59:59`);
      const rows = await rowsEntre(sede, desde, hasta);
      const groups = new Map<string, EpicoRow[]>();
      for (const row of rows) {
        const day = epicoRowDay(row);
        if (!day || day < from || day > to) continue;
        const list = groups.get(day) ?? [];
        list.push(row);
        groups.set(day, list);
      }
      for (const [day, list] of groups) {
        byDay.set(day, resumen(list));
      }
      // Días sin ventas: resumen vacío para marcar epico_ok con 0
      for (const day of eachDay(from, to)) {
        if (!byDay.has(day)) {
          byDay.set(day, {
            count: 0,
            total_cents: 0,
            efectivo_cents: 0,
            datafono_cents: 0,
            transferencia_cents: 0,
            otros_cents: 0,
          });
        }
      }
      out.set(sede.branchId, { ok: true, byDay });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error desconocido';
      out.set(sede.branchId, { ok: false, error: message, byDay });
    }
  }));
  return out;
}

/** Conciliación diaria del mes: venta sistema (cuadres confirmados) vs Epico, por sede. */
export async function epicoConciliation(db: DbClient, user: AuthUser, query: { from?: unknown; to?: unknown }): Promise<ConciliationReport> {
  requireRole(user, VIEW_ROLES);
  const from = validDate(query.from);
  const to = validDate(query.to);
  ensure(to >= from, 'La fecha final no puede ser anterior a la inicial.', 400, 'BAD_REQUEST');
  const days = eachDay(from, to);
  ensure(days.length > 0 && days.length <= 31, 'El rango no puede pasar de 31 días.', 400, 'BAD_REQUEST');

  const sedes = await loadEnabledSedes(db);
  if (!sedes.length) {
    throw new AppError('No hay sedes con Epico conectado.', 409, 'EPICO_NOT_CONFIGURED');
  }

  const cashRows = await db.cashClosing.findMany({
    where: {
      date: { gte: from, lte: to },
      branch: { in: sedes.map((sede) => sede.branchId) },
    },
    select: {
      branch: true,
      date: true,
      status: true,
      sales: true,
      treasurySales: true,
    },
  });

  const confirmed = cashRows
    .filter((row) => row.status === CASH_CONFIRMED)
    .map((row) => ({
      branch: row.branch,
      date: row.date,
      sales: row.sales == null ? null : Number(row.sales),
      treasurySales: row.treasurySales,
    }));
  const pending = cashRows
    .filter((row) => row.status !== CASH_CONFIRMED)
    .map((row) => ({ branch: row.branch, date: row.date }));

  const epicoByBranch = await loadEpicoByBranch(sedes, from, to);
  const rows = buildConciliationRows({
    days,
    sedes: sedes.map((sede) => ({ branchId: sede.branchId, nombre: sede.nombre })),
    confirmed,
    pending,
    epicoByBranch,
  });

  return { from, to, rows, totals: conciliationTotals(rows) };
}
