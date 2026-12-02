import { Prisma } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import { lockBranchDay, requireBranch, requireRole } from '../../shared/access.js';
import { hexId, nowIso, text, validDate } from '../../shared/dates.js';
import { ensure } from '../../shared/errors.js';
import { money } from '../../shared/money.js';
import { CASH_CONFIRMED, DAY_CONFIRMED, type AuthUser } from '../../shared/types.js';
import { writeAudit } from '../audit/audit.service.js';
import {
  cashierMethodsFromDay,
  cashierSummariesFromDay,
  compareMethods,
  DAY_METHODS,
  methodsTotal,
  netDifferences,
  parseSalesCategories,
  type CashierDaySummary,
  type CategoryComparison,
} from './day-report.math.js';
import { serializeCash } from './cuadre.serializer.js';

const DAY_READ: Array<AuthUser['role']> = ['tesoreria', 'gerencia'];

function parseComparisons(value: unknown): CategoryComparison[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const record = item as Record<string, unknown>;
    const name = typeof record.name === 'string' ? record.name : '';
    const reported = Number(record.reported_cents ?? record.cashier_cents ?? record.admin_cents ?? 0);
    const treasury = Number(record.treasury_cents ?? 0);
    const diff = Number(record.diff_cents ?? record.cents ?? reported - treasury);
    if (!name || ![reported, treasury, diff].every(Number.isFinite)) return [];
    return [{ name, reported_cents: reported, treasury_cents: treasury, diff_cents: diff }];
  });
}

export function serializeDayReport(row: {
  id: string;
  branch: string;
  date: string;
  status: string;
  notes: string;
  treasuryCategories: unknown;
  treasuryTotalCents: bigint;
  declaredCents: bigint;
  salesCents: bigint;
  cashShortageCents: bigint;
  categoryComparisons: unknown;
  generalDiffCents: bigint;
  createdBy: string;
  createdAt: string;
}, extras?: { cashier_summaries?: CashierDaySummary[]; cashier_methods?: Array<{ name: string; cents: number }>; cashier_net_cents?: number }) {
  const comparisons = parseComparisons(row.categoryComparisons);
  const summaries = extras?.cashier_summaries ?? [];
  const cashierNet = extras?.cashier_net_cents ?? netDifferences(summaries.map((row) => row.difference_cents));
  return {
    id: row.id,
    branch: row.branch,
    date: row.date,
    status: row.status,
    notes: row.notes,
    treasury_categories: parseSalesCategories(row.treasuryCategories),
    treasury_total_cents: Number(row.treasuryTotalCents),
    declared_cents: Number(row.declaredCents),
    sales_cents: Number(row.salesCents),
    cash_shortage_cents: Number(row.cashShortageCents),
    category_comparisons: comparisons,
    general_diff_cents: Number(row.generalDiffCents),
    cashier_methods: extras?.cashier_methods ?? [],
    cashier_summaries: summaries,
    cashier_net_cents: cashierNet,
    methods_match: comparisons.every((item) => item.diff_cents === 0),
    created_by: row.createdBy,
    created_at: row.createdAt,
    balanced: Number(row.generalDiffCents) === 0,
  };
}

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function dayExtras(rows: Array<{ cashAmount: bigint; card: bigint; transfer: bigint; expensesAmount: bigint; cashier: string; shift: string; declared: bigint; sales: bigint | null; difference: bigint | null }>) {
  const methods = cashierMethodsFromDay(rows.map((row) => ({
    cash: Number(row.cashAmount),
    card: Number(row.card),
    transfer: Number(row.transfer),
    expenses: Number(row.expensesAmount),
  })));
  const summaries = cashierSummariesFromDay(rows.map((row) => ({
    cashier: row.cashier,
    shift: row.shift,
    declared: Number(row.declared),
    sales: row.sales == null ? null : Number(row.sales),
    difference: row.difference == null ? null : Number(row.difference),
  })));
  return {
    cashier_methods: methods,
    cashier_summaries: summaries,
    cashier_net_cents: netDifferences(summaries.map((row) => row.difference_cents)),
  };
}

export async function previewDayReport(db: DbClient, user: AuthUser, data: Record<string, unknown>) {
  requireRole(user, DAY_READ);
  requireBranch(user, data.branch);
  const day = validDate(data.date);
  return buildPreview(db, String(data.branch), day);
}

async function buildPreview(db: DbClient, branch: string, day: string) {
  const cash = await db.cashClosing.findMany({
    where: { branch, date: day },
    orderBy: [{ shift: 'asc' }, { createdAt: 'asc' }],
  });
  const existing = await db.dayReport.findUnique({ where: { branch_date: { branch, date: day } } });
  const pending = cash.filter((row) => row.status !== CASH_CONFIRMED);
  const eligible = cash.length > 0 && pending.length === 0 && !existing;
  const serializedCash = cash.map((row) => serializeCash(row));
  const extras = dayExtras(cash);
  const declared = cash.reduce((sum, row) => sum + Number(row.declared), 0);
  const sales = cash.reduce((sum, row) => sum + Number(row.sales ?? 0), 0);
  let reason = '';
  if (!cash.length) reason = 'No hay cuadres en esa sede y fecha.';
  else if (pending.length) reason = 'Todos los cuadres del día deben estar confirmados por tesorería.';
  else if (existing) reason = 'Ya existe un cierre del día para esa sede y fecha.';
  return {
    eligible,
    reason,
    branch,
    date: day,
    cash: serializedCash,
    declared_cents: declared,
    sales_cents: sales,
    cash_shortage_cents: extras.cashier_net_cents,
    cashier_methods: extras.cashier_methods,
    cashier_summaries: extras.cashier_summaries,
    cashier_net_cents: extras.cashier_net_cents,
    existing: existing ? serializeDayReport(existing, extras) : null,
  };
}

export async function createDayReport(db: DbClient, user: AuthUser, data: Record<string, unknown>) {
  requireRole(user, ['tesoreria']);
  requireBranch(user, data.branch);
  const day = validDate(data.date);
  await lockBranchDay(db, String(data.branch), day);
  const preview = await buildPreview(db, String(data.branch), day);
  ensure(preview.eligible, preview.reason || 'No se puede crear el cierre del día.', 409, 'CONFLICT');
  ensure(Array.isArray(data.categories), 'Completa efectivo, datáfono, transferencia y gastos.');
  const submitted = new Map<string, unknown>();
  for (const row of data.categories) {
    ensure(row != null && typeof row === 'object', 'Valor de tesorería inválido.');
    const record = row as Record<string, unknown>;
    const name = typeof record.name === 'string' ? record.name.trim().toLocaleLowerCase() : '';
    submitted.set(name, record.amount ?? record.cents);
  }
  ensure(DAY_METHODS.every((name) => submitted.has(name.toLocaleLowerCase())), 'Tesorería debe registrar efectivo, datáfono, transferencia y gastos.');
  const treasury = DAY_METHODS.map((name) => ({ name, cents: money(submitted.get(name.toLocaleLowerCase())) }));
  const treasuryTotal = methodsTotal(treasury);
  const comparisons = compareMethods(preview.cashier_methods, treasury);
  const saved = await db.dayReport.create({
    data: {
      id: hexId(),
      branch: preview.branch,
      date: preview.date,
      status: DAY_CONFIRMED,
      notes: text(data.notes, 'Observación de tesorería'),
      treasuryCategories: asJson(treasury),
      treasuryTotalCents: BigInt(treasuryTotal),
      declaredCents: BigInt(preview.declared_cents),
      salesCents: BigInt(preview.sales_cents),
      cashShortageCents: BigInt(preview.cashier_net_cents),
      categoryComparisons: asJson(comparisons),
      generalDiffCents: BigInt(methodsTotal(preview.cashier_methods) - treasuryTotal),
      createdBy: user.id,
      createdAt: nowIso(),
    },
  });
  const serialized = serializeDayReport(saved, {
    cashier_summaries: preview.cashier_summaries,
    cashier_methods: preview.cashier_methods,
    cashier_net_cents: preview.cashier_net_cents,
  });
  await writeAudit(db, user, 'cash.day', serialized);
  return serialized;
}

export async function listDayReports(db: DbClient, user: AuthUser) {
  requireRole(user, DAY_READ);
  const rows = await db.dayReport.findMany({
    where: { branch: { in: user.branches } },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  });
  if (!rows.length) return [];
  const cash = await db.cashClosing.findMany({
    where: { OR: rows.map((row) => ({ branch: row.branch, date: row.date })) },
  });
  const grouped = new Map<string, typeof cash>();
  for (const item of cash) {
    const key = `${item.branch}|${item.date}`;
    const list = grouped.get(key) ?? [];
    list.push(item);
    grouped.set(key, list);
  }
  return rows.map((row) => serializeDayReport(row, dayExtras(grouped.get(`${row.branch}|${row.date}`) ?? [])));
}

export async function getDayReport(db: DbClient, user: AuthUser, id: string) {
  requireRole(user, DAY_READ);
  const row = await db.dayReport.findUnique({ where: { id } });
  ensure(row, 'Cierre del día no encontrado.', 404);
  ensure(user.branches.includes(row.branch), 'No tienes acceso a este registro.', 403, 'FORBIDDEN');
  const cash = await db.cashClosing.findMany({ where: { branch: row.branch, date: row.date } });
  const extras = dayExtras(cash);
  return serializeDayReport(row, extras);
}
