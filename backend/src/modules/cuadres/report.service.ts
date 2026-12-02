import { unlink } from 'node:fs/promises';
import path from 'node:path';
import type { DbClient } from '../../config/database.js';
import { env } from '../../config/env.js';
import { requireRole } from '../../shared/access.js';
import { hexId, nowIso, validDate } from '../../shared/dates.js';
import { ensure } from '../../shared/errors.js';
import { CASH_CONFIRMED, type AuthUser } from '../../shared/types.js';
import { createEvidenceStore, evidenceStore } from '../evidence/evidence.store.js';
import { renderCashierPdf, renderEpicoConciliationPdf, renderExpensePdf, renderSalesPdf } from './report-pdf.js';
import { epicoConciliation } from '../epico/epico-conciliation.js';
import { serializeCash } from './cuadre.serializer.js';
import {
  cashierChargeCents,
  companyChargeCents,
  closingDifference,
  confirmedTransferCents,
  salesBranchRows,
  sumSalesRows,
  type ReportClosing,
} from './report.math.js';
import { cashierTransferChargeCents, parseTransferReviews, rejectedTransferCents } from './transfer-reviews.js';

function categoryCents(rows: Array<{ name: string; cents: number }>, name: string): number {
  return rows.filter((row) => row.name.toLocaleLowerCase() === name.toLocaleLowerCase()).reduce((sum, row) => sum + row.cents, 0);
}

const REPORT_ROLES = ['tesoreria', 'gerencia'] as const;

/** Alcance de sedes para generar reportes (superadmin ve todas). */
export function reportBranchFilter(user: AuthUser, requested?: string): { branch?: string } | { branch: { in: string[] } } | Record<string, never> {
  const seesAllBranches = user.role === 'superadmin';
  if (requested) {
    ensure(seesAllBranches || user.branches.includes(requested), 'No tienes acceso a esta sede.', 403, 'FORBIDDEN');
    return { branch: requested };
  }
  if (seesAllBranches) return {};
  return { branch: { in: user.branches } };
}

export function reportDirectory(evidenceDir = env.EVIDENCE_DIR): string {
  return path.resolve(evidenceDir, 'reports');
}

export function legacyReportDirectory(evidenceDir = env.EVIDENCE_DIR): string {
  return path.resolve(evidenceDir, '..', 'reports');
}

const reportStore = createEvidenceStore(reportDirectory());
const legacyReportStore = createEvidenceStore(legacyReportDirectory());
export const SALES_PDF_PHOTO_LIMIT = 160;

export function assertSalesPhotoCount(count: number): void {
  ensure(
    count <= SALES_PDF_PHOTO_LIMIT,
    `Este día tiene ${count} fotos. El PDF de ventas admite hasta ${SALES_PDF_PHOTO_LIMIT}. Genera el reporte por sede o por jornada.`,
    413,
    'PAYLOAD_TOO_LARGE',
  );
}

const REPORT_KINDS = ['sales', 'expenses', 'cashiers', 'epico_conciliation'] as const;
type ReportKind = (typeof REPORT_KINDS)[number];

function imageBytes(raw: Buffer | null): Buffer | null {
  if (!raw || raw.length < 8) return null;
  const jpeg = raw[0] === 0xff && raw[1] === 0xd8;
  const png = raw[0] === 0x89 && raw[1] === 0x50;
  return jpeg || png ? raw : null;
}

function savedReportView(row: { id: string; kind: string; title: string; fromDate: string; toDate: string; branch: string; shift: string; createdAt: string; byteSize: number }) {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    from_date: row.fromDate,
    to_date: row.toDate,
    branch: row.branch,
    shift: row.shift,
    created_at: row.createdAt,
    byte_size: row.byteSize,
  };
}

async function storePdf(db: DbClient, user: AuthUser, input: { kind: ReportKind; title: string; fromDate: string; toDate: string; branch: string; shift: string; pdf: Buffer }) {
  const id = hexId();
  await reportStore.write(id, input.pdf);
  const row = await db.savedReport.create({
    data: {
      id,
      kind: input.kind,
      title: input.title,
      fromDate: input.fromDate,
      toDate: input.toDate,
      branch: input.branch,
      shift: input.shift,
      createdBy: user.id,
      createdAt: nowIso(),
      byteSize: input.pdf.length,
    },
  });
  return savedReportView(row);
}

function closingFrom(row: ReturnType<typeof serializeCash>): ReportClosing {
  return {
    id: row.id,
    branch: row.branch,
    date: row.date,
    shift: row.shift,
    cashier: row.cashier,
    cash: row.cash,
    card: row.card,
    transfer: row.transfer,
    expenses: row.expenses,
    sales: row.sales,
    declared: row.declared,
    treasurySales: row.treasury_sales,
    difference: row.difference,
    calculatedDifference: row.calculated_difference,
    discountCents: row.discount_cents,
    adminCorrectionCount: row.admin_correction_count ?? 0,
    transferReviews: parseTransferReviews(row.transfer_reviews, row.transfer_evidence),
    shots: cashShots(row),
  };
}

function cashShots(row: ReturnType<typeof serializeCash>): Array<{ label: string; id: string }> {
  const shots: Array<{ label: string; id: string }> = [];
  const push = (label: string, id: string | null | undefined) => {
    if (id) shots.push({ label, id });
  };
  push('Efectivo', row.evidence);
  for (const id of row.card_evidence) push('Datáfono', id);
  for (const id of row.transfer_evidence) push('Transferencia', id);
  for (const id of row.notes_evidence) push('Soporte de notas', id);
  push('Venta sistema', row.sales_evidence);
  push('POS', row.pos_evidence);
  for (const id of row.pos_evidence_extra) push('POS', id);
  return shots;
}

async function confirmedClosings(db: DbClient, user: AuthUser, where: { date?: string; from?: string; to?: string; branch?: string; shift?: string }) {
  requireRole(user, REPORT_ROLES);
  const branchFilter = reportBranchFilter(user, where.branch);
  const rows = await db.cashClosing.findMany({
    where: {
      status: CASH_CONFIRMED,
      ...branchFilter,
      ...(where.date ? { date: where.date } : {}),
      ...(where.from || where.to ? { date: { ...(where.from ? { gte: where.from } : {}), ...(where.to ? { lte: where.to } : {}) } } : {}),
      ...(where.shift ? { shift: where.shift } : {}),
    },
    orderBy: [{ branch: 'asc' }, { date: 'asc' }, { shift: 'asc' }],
  });
  return rows.map((row) => closingFrom(serializeCash(row)));
}

async function branchCatalog(db: DbClient, user: AuthUser, only?: string) {
  const seesAllBranches = user.role === 'superadmin';
  const where = only
    ? { id: only }
    : seesAllBranches
      ? {}
      : { id: { in: user.branches } };
  const rows = await db.branch.findMany({ where, orderBy: { name: 'asc' } });
  return rows.map((row) => ({ id: row.id, name: row.name }));
}

async function namesOf(db: DbClient, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const users = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  return new Map(users.map((user) => [user.id, user.name]));
}

export async function salesReport(db: DbClient, user: AuthUser, query: { date?: unknown; branch?: unknown; shift?: unknown }) {
  const date = validDate(query.date);
  const shift = query.shift === 'Mañana' || query.shift === 'Noche' ? query.shift : undefined;
  const branch = typeof query.branch === 'string' && query.branch ? query.branch : undefined;
  const [closings, branches] = await Promise.all([
    confirmedClosings(db, user, {
      date,
      ...(branch ? { branch } : {}),
      ...(shift ? { shift } : {}),
    }),
    branch ? branchCatalog(db, user, branch) : branchCatalog(db, user),
  ]);
  const names = await namesOf(db, closings.map((row) => row.cashier));
  const table = salesBranchRows(closings, branches.map((item) => item.id));
  return {
    date,
    shift: shift ?? '',
    branch: branch ?? '',
    columns: table.map((row) => ({
      ...row,
      name: branches.find((item) => item.id === row.branch)?.name ?? row.branch,
    })),
    totals: sumSalesRows(table),
    closings: closings.map((row) => {
      const transfer = confirmedTransferCents(row);
      const sales = row.sales || 0;
      return {
        id: row.id,
        branch: row.branch,
        branch_name: branches.find((item) => item.id === row.branch)?.name ?? row.branch,
        shift: row.shift,
        cashier: row.cashier,
        cashier_name: names.get(row.cashier) ?? row.cashier,
        sales,
        cash: row.cash,
        card: row.card,
        transfer,
        reported_transfer: row.transfer,
        expenses: row.expenses,
        declared: row.declared,
        calculated_difference: row.calculatedDifference,
        system_cash: categoryCents(row.treasurySales, 'Efectivo'),
        system_card: categoryCents(row.treasurySales, 'Datáfono'),
        system_transfer: categoryCents(row.treasurySales, 'Transferencia'),
        rejected: rejectedTransferCents(row.transferReviews),
        cashier_rejected: cashierTransferChargeCents(row.transferReviews),
        discount: row.discountCents,
        difference: closingDifference(row),
        shots: row.shots,
      };
    }),
  };
}

export async function expenseReport(db: DbClient, user: AuthUser, query: { date?: unknown }) {
  const date = validDate(query.date);
  const closings = await confirmedClosings(db, user, { date });
  const ids = closings.map((row) => row.id);
  const expenses = ids.length
    ? await db.expense.findMany({ where: { cashId: { in: ids } }, orderBy: [{ branch: 'asc' }, { createdAt: 'asc' }] })
    : [];
  const branches = await branchCatalog(db, user);
  const names = await namesOf(db, expenses.map((row) => row.cashier));
  const byCash = new Map(closings.map((row) => [row.id, row]));
  const items = expenses.map((row) => {
    const cash = row.cashId ? byCash.get(row.cashId) : undefined;
    return {
      id: row.id,
      branch: row.branch,
      branch_name: branches.find((item) => item.id === row.branch)?.name ?? row.branch,
      amount_cents: Number(row.amountCents),
      reason: row.reason,
      merchant: row.merchant,
      shift: row.shift,
      cashier: row.cashier,
      cashier_name: names.get(row.cashier) ?? row.cashier,
      cash_id: row.cashId,
      cash_shift: cash?.shift ?? '',
      evidence: row.evidence,
    };
  });
  const summary = branches
    .map((branch) => {
      const own = items.filter((item) => item.branch === branch.id);
      return { id: branch.id, name: branch.name, count: own.length, total_cents: own.reduce((sum, item) => sum + item.amount_cents, 0) };
    })
    .filter((row) => row.count > 0);
  return {
    date,
    count: items.length,
    total_cents: items.reduce((sum, item) => sum + item.amount_cents, 0),
    branches: summary,
    expenses: items,
  };
}

export async function cashierReport(db: DbClient, user: AuthUser, query: { from?: unknown; to?: unknown }) {
  const from = validDate(query.from);
  const to = validDate(query.to);
  ensure(from <= to, 'La fecha inicial no puede ser posterior a la final.');
  const closings = await confirmedClosings(db, user, { from, to });
  const ids = closings.map((row) => row.id);
  const [requests, fields, branches, names] = await Promise.all([
    ids.length ? db.correctionRequest.findMany({ where: { cashId: { in: ids } }, select: { cashId: true, reason: true, fields: true } }) : [],
    ids.length ? db.cashFieldCorrection.findMany({ where: { cashId: { in: ids } }, select: { cashId: true, field: true, reason: true } }) : [],
    branchCatalog(db, user),
    namesOf(db, closings.map((row) => row.cashier)),
  ]);
  const branchName = new Map(branches.map((row) => [row.id, row.name]));
  const byCashier = new Map<string, typeof closings>();
  for (const row of closings) {
    const list = byCashier.get(row.cashier) ?? [];
    list.push(row);
    byCashier.set(row.cashier, list);
  }
  const cashiers = [...byCashier.entries()].map(([cashier, rows]) => {
    const cashIds = new Set(rows.map((row) => row.id));
    const requestCount = requests.filter((row) => cashIds.has(row.cashId)).length;
    const fieldCount = rows.reduce((sum, row) => sum + Math.max(row.adminCorrectionCount, fields.filter((item) => item.cashId === row.id).length), 0);
    return {
      cashier,
      name: names.get(cashier) ?? cashier,
      closings: rows.length,
      discount_cents: rows.reduce((sum, row) => sum + cashierChargeCents(row), 0),
      company_cents: rows.reduce((sum, row) => sum + companyChargeCents(row), 0),
      requests: requestCount,
      corrections: fieldCount,
      rows: rows.map((row) => ({
        id: row.id,
        date: row.date,
        branch: row.branch,
        branch_name: branchName.get(row.branch) ?? row.branch,
        shift: row.shift,
        sales: row.sales || 0,
        discount_cents: cashierChargeCents(row),
        company_cents: companyChargeCents(row),
        corrections: Math.max(row.adminCorrectionCount || 0, fields.filter((item) => item.cashId === row.id).length),
        requests: requests.filter((item) => item.cashId === row.id).map((item) => item.reason),
      })),
    };
  }).sort((a, b) => b.discount_cents - a.discount_cents || a.name.localeCompare(b.name, 'es'));
  return {
    from,
    to,
    closings: closings.length,
    discount_cents: cashiers.reduce((sum, row) => sum + row.discount_cents, 0),
    company_cents: cashiers.reduce((sum, row) => sum + row.company_cents, 0),
    corrections: cashiers.reduce((sum, row) => sum + row.corrections, 0),
    requests: cashiers.reduce((sum, row) => sum + row.requests, 0),
    cashiers,
  };
}

export async function saveSalesPdf(db: DbClient, user: AuthUser, query: { date?: unknown; branch?: unknown; shift?: unknown }) {
  const report = await salesReport(db, user, query);
  const branchName = report.columns.length === 1 ? report.columns[0]?.name : 'todas las sedes';
  const shift = report.shift === 'Mañana' ? 'a. m.' : report.shift === 'Noche' ? 'p. m.' : 'día completo';
  const pdf = await renderSalesPdf({
    ...report,
    closings: report.closings.map((row) => ({
      branch_name: row.branch_name,
      cashier_name: row.cashier_name,
      shift: row.shift,
      sales: row.sales,
      cash: row.cash,
      card: row.card,
      transfer: row.transfer,
      reported_transfer: row.reported_transfer,
      expenses: row.expenses,
      difference: row.difference,
      declared: row.declared,
      calculated_difference: row.calculated_difference,
      system_cash: row.system_cash,
      system_card: row.system_card,
      system_transfer: row.system_transfer,
      rejected: row.rejected,
      cashier_rejected: row.cashier_rejected,
      discount: row.discount,
    })),
  });
  return storePdf(db, user, {
    kind: 'sales',
    title: `Ventas ${report.date} · ${branchName ?? 'sedes'} · ${shift}`,
    fromDate: report.date,
    toDate: report.date,
    branch: report.branch,
    shift: report.shift,
    pdf,
  });
}

export async function saveExpensePdf(db: DbClient, user: AuthUser, query: { date?: unknown }) {
  const report = await expenseReport(db, user, query);
  const expenses = [];
  for (const item of report.expenses) {
    const raw = item.evidence ? await evidenceStore.read(item.evidence) : null;
    expenses.push({ ...item, image: imageBytes(raw) });
  }
  const pdf = await renderExpensePdf({ ...report, expenses });
  return storePdf(db, user, {
    kind: 'expenses',
    title: `Gastos ${report.date}`,
    fromDate: report.date,
    toDate: report.date,
    branch: '',
    shift: '',
    pdf,
  });
}

export async function saveCashierPdf(db: DbClient, user: AuthUser, query: { from?: unknown; to?: unknown }) {
  const report = await cashierReport(db, user, query);
  const pdf = await renderCashierPdf(report);
  return storePdf(db, user, {
    kind: 'cashiers',
    title: `Quincena de cajeros ${report.from} a ${report.to}`,
    fromDate: report.from,
    toDate: report.to,
    branch: '',
    shift: '',
    pdf,
  });
}

/** Genera y guarda el PDF solo si la conciliación y el render terminan bien. */
export async function saveEpicoConciliationPdf(db: DbClient, user: AuthUser, query: { from?: unknown; to?: unknown }) {
  requireRole(user, REPORT_ROLES);
  const report = await epicoConciliation(db, user, query);
  const pdf = await renderEpicoConciliationPdf({
    from: report.from,
    to: report.to,
    generated_at: nowIso(),
    generated_by: user.name || user.id,
    rows: report.rows,
    totals: report.totals,
  });
  return storePdf(db, user, {
    kind: 'epico_conciliation',
    title: `Conciliación Epico ${report.from} a ${report.to}`,
    fromDate: report.from,
    toDate: report.to,
    branch: '',
    shift: '',
    pdf,
  });
}

export function canReadSavedReport(user: AuthUser, branch: string, allBranches: string[]): boolean {
  if (user.role === 'superadmin') return true;
  if (branch) return user.branches.includes(branch);
  return allBranches.every((id) => user.branches.includes(id));
}

async function catalogBranchIds(db: DbClient): Promise<string[]> {
  const rows = await db.branch.findMany({ select: { id: true } });
  return rows.map((row) => row.id);
}

async function assertSavedReportVisible(db: DbClient, user: AuthUser, branch: string) {
  const allBranches = branch ? [] : await catalogBranchIds(db);
  ensure(canReadSavedReport(user, branch, allBranches), 'No tienes acceso a esta sede.', 403, 'FORBIDDEN');
}

export async function listSavedReports(db: DbClient, user: AuthUser, kind: unknown) {
  requireRole(user, REPORT_ROLES);
  ensure(typeof kind === 'string' && (REPORT_KINDS as readonly string[]).includes(kind), 'Tipo de reporte inválido.');
  const allBranches = user.role === 'superadmin' ? [] : await catalogBranchIds(db);
  const coversAll = user.role === 'superadmin' || canReadSavedReport(user, '', allBranches);
  const rows = await db.savedReport.findMany({
    where: {
      kind,
      ...(user.role === 'superadmin' ? {} : {
        OR: [
          { branch: { in: user.branches } },
          ...(coversAll ? [{ branch: '' }] : []),
        ],
      }),
    },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  return rows.map(savedReportView);
}

export async function deleteSavedReport(db: DbClient, user: AuthUser, id: string) {
  requireRole(user, REPORT_ROLES);
  ensure(user.role === 'superadmin' || user.role === 'tesoreria', 'No tienes permiso para esta acción.', 403, 'FORBIDDEN');
  const row = await db.savedReport.findUnique({ where: { id } });
  ensure(row, 'PDF no encontrado.', 404);
  await assertSavedReportVisible(db, user, row.branch);
  await db.savedReport.delete({ where: { id } });
  for (const store of [reportStore, legacyReportStore]) {
    await unlink(store.filePath(id)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
  return { ok: true };
}

export async function readSavedReport(db: DbClient, user: AuthUser, id: string) {
  requireRole(user, REPORT_ROLES);
  const row = await db.savedReport.findUnique({ where: { id } });
  ensure(row, 'PDF no encontrado.', 404);
  await assertSavedReportVisible(db, user, row.branch);
  const data = (await reportStore.read(id)) ?? (await legacyReportStore.read(id));
  ensure(data, 'El archivo del PDF no está disponible.', 404);
  const filename = `${row.kind}-${row.fromDate}${row.toDate !== row.fromDate ? `-a-${row.toDate}` : ''}.pdf`;
  return { filename, data };
}
