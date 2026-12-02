import { Prisma, type CashClosing } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import { lockBranchDay, requireBranch, requireRole } from '../../shared/access.js';
import { isDraft, inAdminQueue, inCashierCorrection, inTreasuryQueue, overrideAllowed, salesLockedForReview } from '../../shared/cash-status.js';
import { businessDayBogota, hexId, isLaterBusinessTime, nowIso, nowTimeBogota, snapCashBusinessDate, text, validDate } from '../../shared/dates.js';
import { ensure } from '../../shared/errors.js';
import { copTextToCents, denominationTotalCents, money, signedMoney } from '../../shared/money.js';
import { hasPermission, requirePermission } from '../../shared/permissions.js';
import { asStringArray, jsonClone } from '../../shared/serialize.js';
import { cashShiftConflict, expenseBlockedByCash, expenseMatchesCashShift } from '../../shared/shifts.js';
import {
  CASH_ADMIN_CORRECTION,
  CASH_CANCELLED,
  CASH_CONFIRMED,
  CASH_CREATED,
  CASH_DRAFT,
  CASH_REVIEWED,
  CASH_STATUSES,
  CORRECTION_BLOCKING,
  CORRECTION_OPEN,
  type AuthUser,
} from '../../shared/types.js';
import { writeAudit } from '../audit/audit.service.js';
import { validateEvidence } from '../evidence/evidence.service.js';
import { readCashPhotoLimits } from '../system/cash-photo-limits.js';
import { activeSegments, DAY_MAX_SEGMENTS, dayTransferReviews, recalcDay, segmentMoneyPatch, syncDayExpenses } from './day-recalc.js';
import { segmentOwningTransfer } from './day-segments.js';
import { parseDevolucionesInput, parseDevolucionesStored, sumAfectan, ventaEfectiva, type Devolucion } from './devoluciones.js';
import {
  asExpenseShift,
  asShift,
  canClaimCashDraft,
  cardPhotoLimitMessage,
  draftUpsertMode,
  collectCardPhotos,
  declaredFrom,
  jsonOrNull,
  linkedEvidenceIds,
  loadPendingExpenses,
  moneyOrZero,
  originalSnapshot,
  parseDenominations,
  readNotesEvidenceIds,
  readPhotoIds,
  resolveCashier,
  submitProvenanceFromDraft,
  transferPhotoLimitMessage,
  uniqueEvidenceIds,
} from './cash-input.js';
import { assertCashVersion, readVersion, updateCashVersioned } from './cash-version.js';
import { ensureMoneyEditable, revertConfirmedStatus } from './superadmin-cash.js';
import { correctionIncludes } from './correction-fields.js';
import { getCashDetail, getCashRecord, getExpenseRecord, listCash, listExpenses, listOwnDrafts } from './cuadre.repository.js';
import { serializeCash, serializeExpense, type SerializedCash } from './cuadre.serializer.js';
import { cashierPosReported, treasuryChargeSummary, parseSalesCategories, posSalesFromTreasury, treasurySalesExceedSystem } from './day-report.math.js';
import { buildCashierTransferReviews, cashierTransferChargeCents, companyTransferAssumeCents, pendingTransferCount, parseTransferReviews, rejectedTransfersNeedCharge, transferAfterRemovingPhoto } from './transfer-reviews.js';

export async function createExpense(db: DbClient, user: AuthUser, data: Record<string, unknown>) {
  const cashId = typeof data.cash_id === 'string' && data.cash_id ? data.cash_id : null;
  if (cashId) return createExpenseForCorrection(db, user, cashId, data);
  requireRole(user, ['cajero']);
  requireBranch(user, data.branch);
  const day = validDate(data.date);
  await lockBranchDay(db, String(data.branch), day);
  const shift = asExpenseShift(data.shift);
  const dayCash = await db.cashClosing.findMany({
    where: { cashier: user.id, branch: data.branch, date: day },
    select: { shift: true, status: true, closingKind: true, dayClosedAt: true },
  });
  const submitted = dayCash.filter((row) => row.status !== CASH_DRAFT && row.status !== CASH_CANCELLED);
  const closedDay = submitted.some((row) => row.closingKind === 'day' && (row.dayClosedAt != null || row.status !== CASH_CREATED));
  ensure(!closedDay, 'El día ya fue cerrado. Si falta un gasto, pide una corrección del cuadre.', 409, 'CONFLICT');
  const legacy = submitted.filter((row) => row.closingKind !== 'day');
  const expenseBlock = expenseBlockedByCash(legacy.map((row) => row.shift), shift);
  ensure(!expenseBlock, expenseBlock ?? '', 409, 'CONFLICT');
  const amount = money(data.amount);
  ensure(amount > 0, 'El gasto debe ser mayor que cero.');
  const item = {
    id: hexId(),
    branch: String(data.branch),
    cashier: user.id,
    date: day,
    shift,
    amountCents: BigInt(amount),
    reason: text(data.reason, 'Motivo del gasto'),
    merchant: text(data.merchant, 'Lugar de compra', 200),
    evidence: (await validateEvidence(db, user, data.evidence, String(data.branch), true)) ?? '',
    cashId: null,
    createdAt: nowIso(),
  };
  const saved = await db.expense.create({ data: item });
  const serialized = serializeExpense(saved);
  await writeAudit(db, user, 'expense.create', serialized);
  return serialized;
}

async function createExpenseForCorrection(
  db: DbClient,
  user: AuthUser,
  cashId: string,
  data: Record<string, unknown>,
) {
  const cash = await getCashRecord(db, user, cashId);
  ensure(user.id === cash.cashier || user.role === 'superadmin', 'Solo el responsable del cuadre puede agregar este gasto.', 403, 'FORBIDDEN');
  ensure(inCashierCorrection(cash), 'Solo puedes agregar un gasto durante una corrección abierta.', 409, 'CONFLICT');
  const open = await db.correctionRequest.findMany({
    where: { cashId, status: { in: [...CORRECTION_OPEN] } },
  });
  const mine = open.filter((row) => row.assigneeId === user.id || user.role === 'superadmin');
  const fields = mine.flatMap((row) => (Array.isArray(row.fields) ? row.fields as string[] : []));
  ensure(correctionIncludes(fields, 'expenses'), 'Esta corrección no permite agregar gastos.', 409, 'CONFLICT');
  requireBranch(user, cash.branch);
  await lockBranchDay(db, cash.branch, cash.date);
  const fallbackShift = cash.shift === 'Noche' ? 'Noche' : 'Mañana';
  const shift = asExpenseShift(data.shift ?? fallbackShift);
  ensure(expenseMatchesCashShift(shift, cash.shift), 'La jornada del gasto no corresponde al cuadre.');
  const amount = money(data.amount);
  ensure(amount > 0, 'El gasto debe ser mayor que cero.');
  const saved = await db.expense.create({
    data: {
      id: hexId(),
      branch: cash.branch,
      cashier: cash.cashier,
      date: cash.date,
      shift,
      amountCents: BigInt(amount),
      reason: text(data.reason, 'Motivo del gasto'),
      merchant: text(data.merchant, 'Lugar de compra', 200),
      evidence: (await validateEvidence(db, user, data.evidence, cash.branch, true)) ?? '',
      cashId: cash.id,
      createdAt: nowIso(),
    },
  });
  if (cash.closingKind === 'day') {
    const pointed = [...new Set(mine.flatMap((row) => row.segmentId ? [row.segmentId] : []))];
    await syncDayExpenses(db, cash.id, pointed.length === 1 ? pointed[0] : undefined);
    await recalcDay(db, cash.id);
  }
  const serialized = serializeExpense(saved);
  await writeAudit(db, user, 'expense.create', serialized, undefined, { reason: 'Gasto agregado en corrección', field: 'expenses' });
  return serialized;
}

async function assertUniqueShift(
  db: DbClient,
  branch: string,
  day: string,
  cashierId: string,
  shift: string,
  ignoreId?: string,
) {
  const existing = await db.cashClosing.findMany({
    where: { branch, date: day, cashier: cashierId },
    select: { id: true, shift: true, status: true },
  });
  const others = existing.filter((row) => row.id !== ignoreId && row.status !== CASH_DRAFT);
  const shiftBlock = cashShiftConflict(others.map((row) => row.shift), shift);
  ensure(!shiftBlock, shiftBlock ?? '', 409, 'CONFLICT');
}

export async function saveCashDraft(db: DbClient, user: AuthUser, data: Record<string, unknown>): Promise<SerializedCash> {
  requirePermission(user, user.role === 'cajero' ? 'create_reconciliation' : 'create_reconciliation_as_admin');
  requireBranch(user, data.branch);
  const day = cashierBusinessDay(user, validDate(data.date));
  const shift = asShift(data.shift);
  const { cashierId, createdByRole, creationReason } = await resolveCashier(db, user, data, String(data.branch));
  await lockBranchDay(db, String(data.branch), day);
  const denominations = parseDenominations(data.denominations, false);
  const values = {
    cash: denominations ? denominationTotalCents(denominations) : moneyOrZero(data.cash),
    card: moneyOrZero(data.card),
    transfer: moneyOrZero(data.transfer),
    opening: 0,
  };
  let openDay = await findSubmittedDay(db, String(data.branch), day, cashierId);
  const requestedIdEarly = typeof data.id === 'string' && data.id ? data.id : null;
  // El id puede apuntar al día ya enviado (1er arqueo); si sigue abierto, continúalo.
  if (!openDay && requestedIdEarly) {
    openDay = await openDayById(db, user, requestedIdEarly, String(data.branch), cashierId);
  }
  const pending = await loadPendingExpenses(db, user, cashierId, String(data.branch), day, openDay ? null : shift);
  const expensesTotal = pending.reduce((sum, item) => sum + Number(item.amountCents), 0);
  const limits = await readCashPhotoLimits(db);
  const cardPhotos = collectCardPhotos(data).filter(Boolean);
  if (cardPhotos.length) ensure(cardPhotos.length <= limits.card, cardPhotoLimitMessage(limits.card));
  const transferPhotos = uniqueEvidenceIds(data.transfer_evidence, limits.transfer, transferPhotoLimitMessage(limits.transfer));
  const requestedId = typeof data.id === 'string' && data.id ? data.id : null;
  const existingId = openDay && requestedId === openDay.id ? null : requestedId;
  const current = existingId
    ? await db.cashClosing.findUnique({ where: { id: existingId } })
    : openDay ? null : await db.cashClosing.findFirst({
      where: { branch: String(data.branch), date: day, shift, cashier: cashierId, status: CASH_DRAFT, createdBy: user.id },
    });
  const mode = draftUpsertMode(existingId, Boolean(current));
  ensure(mode !== 'missing', 'Ese borrador ya no existe.', 404);
  if (current && mode === 'update') {
    ensure(isDraft(current.status), 'Este cuadre ya no es un borrador.', 409, 'CONFLICT');
    ensure(canClaimCashDraft(current, user.id, user.role), 'No puedes editar este borrador.', 403, 'FORBIDDEN');
  }
  if (openDay) {
    ensure(openDay.status === CASH_CREATED && openDay.dayClosedAt == null, 'El día ya fue cerrado.', 409, 'CONFLICT');
    ensure(
      user.id === openDay.cashier || user.id === openDay.createdBy || user.role === 'superadmin',
      'No puedes editar este borrador.',
      403,
      'FORBIDDEN',
    );
  }
  const segmentDraft = openDay ? await db.cashSegment.findFirst({ where: { cashId: openDay.id, status: CASH_DRAFT } }) : null;
  const allowedIds = new Set([...linkedEvidenceIds(current), ...linkedEvidenceIds(segmentDraft)]);
  const cardIds = cardPhotos.length ? await readPhotoIds(db, user, cardPhotos, String(data.branch), allowedIds) : [];
  const transferIds = transferPhotos.length ? await readPhotoIds(db, user, transferPhotos, String(data.branch), allowedIds) : [];
  const transferBuilt = buildCashierTransferReviews(transferIds, data, { requireAmounts: false });
  if (transferBuilt.totalCents != null) values.transfer = transferBuilt.totalCents;
  const posEvidence = data.pos_evidence ? await readPhotoIds(db, user, [data.pos_evidence], String(data.branch), allowedIds).then((ids) => ids[0] ?? null) : null;
  const declared = declaredFrom(values.cash, values.card, values.transfer, expensesTotal);
  const notes = String(data.notes ?? '').slice(0, 1000);
  const notesEvidence = await readNotesEvidenceIds(db, user, data, String(data.branch), allowedIds, limits.notes);
  if (openDay) {
    const active = await activeSegments(db, openDay.id);
    const sequence = active.length + 1;
    const body = {
      kind: sequence >= DAY_MAX_SEGMENTS ? 'cierre' : 'arqueo',
      sequence,
      timeLabel: '',
      cashAmount: BigInt(values.cash),
      card: BigInt(values.card),
      transfer: BigInt(values.transfer),
      expensesAmount: BigInt(expensesTotal),
      declared: BigInt(declared),
      notes,
      notesEvidence,
      evidence: cardIds[0] ?? null,
      cardEvidence: cardIds.slice(1),
      posEvidence,
      denominations: jsonOrNull(denominations),
      transferEvidence: transferIds,
      transferReviews: transferBuilt.reviews as unknown as Prisma.InputJsonValue,
      expenseIds: pending.map((item) => item.id),
      status: CASH_DRAFT,
    };
    if (segmentDraft) await db.cashSegment.update({ where: { id: segmentDraft.id }, data: body });
    else await db.cashSegment.create({ data: { id: hexId(), cashId: openDay.id, ...body, createdAt: nowIso() } });
    if (current) await db.cashClosing.delete({ where: { id: current.id } });
    const serialized = serializeCash(openDay, { segments: active });
    await writeAudit(db, user, 'cash.segment.draft', { id: openDay.id, sequence, kind: body.kind }, current ? serializeCash(current) : null, {
      reason: current ? 'Borrador del cierre guardado en el día; borrador anterior consumido' : 'Borrador del cierre guardado en el día',
      field: 'segments',
    });
    return serialized;
  }
  if (current && mode === 'update') {
    const saved = await updateCashVersioned(db, current.id, current.version, {
      branch: String(data.branch),
      date: day,
      shift,
      cashier: cashierId,
      opening: BigInt(0),
      cashAmount: BigInt(values.cash),
      card: BigInt(values.card),
      transfer: BigInt(values.transfer),
      expensesAmount: BigInt(expensesTotal),
      declared: BigInt(declared),
      notes,
      notesEvidence,
      evidence: cardIds[0] ?? null,
      cardEvidence: cardIds.slice(1),
      posEvidence,
      denominations: jsonOrNull(denominations),
      transferEvidence: transferIds,
      transferReviews: transferBuilt.reviews as unknown as Prisma.InputJsonValue,
      expenseIds: pending.map((item) => item.id),
      creationReason: user.role === 'cajero' ? current.creationReason : creationReason,
    });
    const serialized = serializeCash(saved);
    await writeAudit(db, user, 'cash.draft', serialized, serializeCash(current));
    return serialized;
  }
  const id = hexId();
  const snapshot = originalSnapshot({
    cash: values.cash,
    card: values.card,
    transfer: values.transfer,
    expenses: expensesTotal,
    declared,
    denominations,
    notes,
    evidence: cardIds[0] ?? null,
    cardEvidence: cardIds.slice(1),
    posEvidence,
    transferEvidence: transferIds,
    notesEvidence,
  });
  const saved = await db.cashClosing.create({
    data: {
      id,
      branch: String(data.branch),
      date: day,
      shift,
      cashier: cashierId,
      opening: BigInt(0),
      cashAmount: BigInt(values.cash),
      card: BigInt(values.card),
      transfer: BigInt(values.transfer),
      expensesAmount: BigInt(expensesTotal),
      declared: BigInt(declared),
      sales: null,
      difference: null,
      status: CASH_DRAFT,
      notes,
      notesEvidence,
      evidence: cardIds[0] ?? null,
      cardEvidence: cardIds.slice(1),
      posEvidence,
      denominations: jsonOrNull(denominations),
      transferEvidence: transferIds,
      transferReviews: transferBuilt.reviews as unknown as Prisma.InputJsonValue,
      expenseIds: pending.map((item) => item.id),
      createdAt: nowIso(),
      version: 1,
      createdBy: user.id,
      createdByRole,
      creationReason,
      originalSnapshot: snapshot as Prisma.InputJsonValue,
    },
  });
  const serialized = serializeCash(saved);
  await writeAudit(db, user, 'cash.draft', serialized);
  return serialized;
}

export async function deleteCashDraft(db: DbClient, user: AuthUser, id: string) {
  const item = await getCashRecord(db, user, id);
  await lockBranchDay(db, item.branch, item.date);
  ensure(isDraft(item.status), 'Los cuadres enviados se anulan, no se borran.', 409, 'CONFLICT');
  const ownDraft = item.createdBy === user.id || item.cashier === user.id;
  if (!ownDraft) requirePermission(user, 'delete_cashier_cash');
  const before = serializeCash(item);
  await db.expense.updateMany({ where: { cashId: id }, data: { cashId: null } });
  await db.correctionRequest.deleteMany({ where: { cashId: id } });
  await db.cashFieldCorrection.deleteMany({ where: { cashId: id } });
  await db.cashClosing.delete({ where: { id } });
  await writeAudit(db, user, 'cash.draft.delete', { id, status: CASH_CANCELLED }, before, {
    previousStatus: item.status,
    newStatus: CASH_CANCELLED,
    reason: ownDraft ? 'Borrador eliminado' : 'Borrador eliminado por administrador del sistema',
  });
  return { ok: true };
}

/** Descarta el borrador del cierre guardado dentro de un día abierto. */
export async function deleteSegmentDraft(db: DbClient, user: AuthUser, cashId: string) {
  const item = await getCashRecord(db, user, cashId);
  await lockBranchDay(db, item.branch, item.date);
  ensure(item.closingKind === 'day', 'Este cuadre no tiene arqueos.', 409, 'CONFLICT');
  ensure(
    user.id === item.cashier || user.id === item.createdBy || user.role === 'superadmin',
    'No puedes eliminar este borrador.',
    403,
    'FORBIDDEN',
  );
  const draft = await db.cashSegment.findFirst({ where: { cashId, status: CASH_DRAFT } });
  ensure(draft, 'Ese borrador ya no existe.', 404);
  await db.cashSegment.delete({ where: { id: draft.id } });
  await writeAudit(db, user, 'cash.segment.draft.delete', { id: cashId, sequence: draft.sequence }, null, {
    reason: 'Borrador del cierre eliminado',
    field: 'segments',
  });
  return { ok: true };
}

/** Anula un cuadre enviado sin borrar su historial: solicitudes, correcciones y arqueos se conservan. */
export async function cancelCash(db: DbClient, user: AuthUser, id: string, data: Record<string, unknown>) {
  requirePermission(user, 'delete_cashier_cash');
  const item = await getCashRecord(db, user, id);
  await lockBranchDay(db, item.branch, item.date);
  ensure(!isDraft(item.status), 'Los borradores se eliminan, no se anulan.', 409, 'CONFLICT');
  ensure(item.status !== CASH_CANCELLED, 'Este cuadre ya está anulado.', 409, 'CONFLICT');
  ensure(item.status !== CASH_CONFIRMED, 'Un cuadre confirmado no se anula. Primero revierte la confirmación.', 409, 'CONFLICT');
  const reason = text(data.reason, 'Motivo de la anulación', 500);
  assertCashVersion(item.version, data);
  const unlinked = await db.expense.updateMany({ where: { cashId: id }, data: { cashId: null } });
  const saved = await updateCashVersioned(db, id, item.version, {
    status: CASH_CANCELLED,
    cancelledAt: nowIso(),
    cancelledBy: user.id,
  });
  const segments = item.closingKind === 'day' ? await activeSegments(db, id) : [];
  const serialized = serializeCash(saved, { segments });
  await writeAudit(db, user, 'cash.cancel', serialized, serializeCash(item), {
    previousStatus: item.status,
    newStatus: CASH_CANCELLED,
    reason,
    field: 'status',
    newValue: `${unlinked.count} gastos desvinculados`,
  });
  return serialized;
}

/** Cierre por día ya enviado del cajero en esa sede y fecha (los borradores no cuentan). */
function findSubmittedDay(db: DbClient, branch: string, day: string, cashierId: string) {
  return db.cashClosing.findFirst({
    where: { branch, date: day, cashier: cashierId, closingKind: 'day', status: { not: CASH_DRAFT } },
  });
}

/**
 * Día abierto resuelto por su id (el que manda el frontend). El 1er arqueo
 * actualiza el borrador en sitio, así que el id del borrador pasa a ser el del
 * día enviado. Esto hace el 2º arqueo resiliente a desajustes de fecha/cajero.
 */
async function openDayById(db: DbClient, user: AuthUser, id: string, branch: string, cashierId: string) {
  const row = await db.cashClosing.findUnique({ where: { id } });
  if (!row) return null;
  const abierto = row.branch === branch && row.closingKind === 'day' && row.status === CASH_CREATED && row.dayClosedAt == null;
  const puede = row.cashier === cashierId || row.createdBy === user.id || user.role === 'superadmin';
  return abierto && puede ? row : null;
}

function cashierBusinessDay(user: AuthUser, requested: string): string {
  if (user.role === 'cajero') {
    ensure(requested === businessDayBogota(), 'El cuadre del cajero corresponde al día en curso.', 400, 'BAD_REQUEST');
  }
  return snapCashBusinessDate(requested);
}

function declaredClock(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  ensure(/^\d{2}:\d{2}$/.test(value), 'La hora declarada debe tener formato HH:mm.', 400, 'BAD_REQUEST');
  const [hour, minute] = value.split(':').map(Number);
  ensure((hour ?? 24) < 24 && (minute ?? 60) < 60, 'La hora declarada debe tener formato HH:mm.', 400, 'BAD_REQUEST');
  return value;
}

export async function createCash(db: DbClient, user: AuthUser, data: Record<string, unknown>): Promise<SerializedCash> {
  if (user.role === 'cajero') requirePermission(user, 'create_reconciliation');
  else requirePermission(user, 'create_reconciliation_as_admin');
  requireBranch(user, data.branch);
  const day = cashierBusinessDay(user, validDate(data.date));
  const shift = asShift(data.shift);
  const { cashierId, createdByRole, creationReason } = await resolveCashier(db, user, data, String(data.branch));
  await lockBranchDay(db, String(data.branch), day);
  ensure(money(data.opening ?? 0) === 0, 'Reporta el efectivo de ventas sin incluir la base de caja.');
  const denominations = parseDenominations(data.denominations);
  const values = {
    cash: denominations ? denominationTotalCents(denominations) : moneyOrZero(data.cash),
    card: moneyOrZero(data.card),
    transfer: moneyOrZero(data.transfer),
    opening: 0,
  };
  const tramo = data.tramo === 'arqueo' || data.tramo === 'cierre' ? data.tramo : '';
  let openDay = tramo ? await findSubmittedDay(db, String(data.branch), day, cashierId) : null;
  const requestedDraftId = typeof data.draft_id === 'string' ? data.draft_id : typeof data.id === 'string' ? data.id : '';
  // El 1er arqueo actualiza el borrador en sitio, así que su id = el del día ya enviado.
  // Si ese id apunta a un día abierto, continúalo aunque findSubmittedDay no lo case por fecha/cajero.
  if (!openDay && tramo && requestedDraftId) {
    openDay = await openDayById(db, user, requestedDraftId, String(data.branch), cashierId);
  }
  const draftId = openDay && requestedDraftId === openDay.id ? '' : requestedDraftId;
  const draft = draftId ? await db.cashClosing.findUnique({ where: { id: draftId } }) : await db.cashClosing.findFirst({
    where: { branch: String(data.branch), date: day, shift, cashier: cashierId, status: CASH_DRAFT, createdBy: user.id },
  });
  if (draftId) ensure(draft, 'Borrador no encontrado.', 404);
  if (draft) {
    ensure(isDraft(draft.status), 'Este cuadre ya no es un borrador.', 409, 'CONFLICT');
    ensure(canClaimCashDraft(draft, user.id, user.role), 'No puedes enviar este borrador.', 403, 'FORBIDDEN');
  }
  const segmentDraft = openDay ? await db.cashSegment.findFirst({ where: { cashId: openDay.id, status: CASH_DRAFT } }) : null;
  const pendingAll = await loadPendingExpenses(db, user, cashierId, String(data.branch), day, openDay ? null : shift);
  // Si el frontend indica qué gastos adjuntar a este arqueo, se usan solo esos (de entre los pendientes válidos).
  const chosenIds = Array.isArray(data.expense_ids)
    ? new Set(data.expense_ids.filter((x): x is string => typeof x === 'string'))
    : null;
  const pending = chosenIds ? pendingAll.filter((item) => chosenIds.has(item.id)) : pendingAll;
  const expensesTotal = pending.reduce((sum, item) => sum + Number(item.amountCents), 0);
  const limits = await readCashPhotoLimits(db);
  const cardPhotos = collectCardPhotos(data);
  ensure(cardPhotos.length >= 1 && cardPhotos.length <= limits.card, cardPhotoLimitMessage(limits.card));
  const allowedIds = new Set([...linkedEvidenceIds(draft), ...linkedEvidenceIds(segmentDraft)]);
  const cardIds = await readPhotoIds(db, user, cardPhotos, String(data.branch), allowedIds);
  const photos = uniqueEvidenceIds(data.transfer_evidence, limits.transfer, transferPhotoLimitMessage(limits.transfer));
  const transferIds = await readPhotoIds(db, user, photos, String(data.branch), allowedIds);
  const transferBuilt = buildCashierTransferReviews(transferIds, data, { requireAmounts: true });
  if (transferBuilt.totalCents != null) values.transfer = transferBuilt.totalCents;
  ensure(values.transfer === 0 || photos.length > 0, 'Adjunta las fotos de las transferencias.');
  const posRaw = typeof data.pos_evidence === 'string' ? data.pos_evidence.trim() : '';
  ensure(posRaw, 'Sube la foto de la tirilla de cierre del POS.');
  const posEvidence = (await readPhotoIds(db, user, [posRaw], String(data.branch), allowedIds))[0] ?? null;
  ensure(posEvidence, 'Sube la foto de la tirilla de cierre del POS.');
  const declared = declaredFrom(values.cash, values.card, values.transfer, expensesTotal, values.opening);
  ensure(declared >= 0, 'El recaudo calculado no puede ser negativo.');
  const notes = String(data.notes ?? '').slice(0, 1000);
  const notesEvidence = await readNotesEvidenceIds(db, user, data, String(data.branch), allowedIds, limits.notes);
  const snapshot = originalSnapshot({
    cash: values.cash,
    card: values.card,
    transfer: values.transfer,
    expenses: expensesTotal,
    declared,
    denominations,
    notes,
    evidence: cardIds[0] ?? null,
    cardEvidence: cardIds.slice(1),
    posEvidence,
    transferEvidence: transferIds,
    notesEvidence,
  });
  const { createdBy: submitCreatedBy, createdByRole: submitCreatedByRole, creationReason: submitCreationReason } = submitProvenanceFromDraft(
    draft,
    user.id,
    { createdByRole, creationReason },
  );
  const payload = {
    branch: String(data.branch),
    date: day,
    shift,
    cashier: cashierId,
    opening: BigInt(values.opening),
    cashAmount: BigInt(values.cash),
    card: BigInt(values.card),
    transfer: BigInt(values.transfer),
    expensesAmount: BigInt(expensesTotal),
    declared: BigInt(declared),
    sales: null as bigint | null,
    difference: null as bigint | null,
    status: CASH_CREATED,
    notes,
    notesEvidence,
    evidence: cardIds[0] ?? null,
    cardEvidence: cardIds.slice(1),
    posEvidence,
    denominations: jsonOrNull(denominations),
    transferEvidence: transferIds,
    transferReviews: transferBuilt.reviews as unknown as Prisma.InputJsonValue,
    expenseIds: pending.map((item) => item.id),
    createdBy: submitCreatedBy,
    createdByRole: submitCreatedByRole,
    creationReason: submitCreationReason,
    originalSnapshot: snapshot as Prisma.InputJsonValue,
    reviewReturnTo: null as string | null,
    devoluciones: parseDevolucionesInput(data.devoluciones) as unknown as Prisma.InputJsonValue,
  };
  const segmentBody = {
    cashAmount: payload.cashAmount,
    card: payload.card,
    transfer: payload.transfer,
    expensesAmount: payload.expensesAmount,
    declared: payload.declared,
    notes: payload.notes,
    denominations: payload.denominations ?? undefined,
    evidence: payload.evidence,
    cardEvidence: payload.cardEvidence ?? undefined,
    posEvidence: payload.posEvidence,
    transferEvidence: payload.transferEvidence,
    transferReviews: payload.transferReviews,
    notesEvidence: payload.notesEvidence ?? undefined,
    expenseIds: payload.expenseIds,
  };
  const declaredTime = declaredClock(data.time_label);
  // El primer arqueo DEBE declarar la hora de cierre: la ventana de ventas de Epico (08:00 → cierre) la necesita.
  if (tramo === 'arqueo') {
    ensure(declaredTime, 'Declara la hora de cierre del arqueo.', 400, 'BAD_REQUEST');
  }
  const recordedAt = tramo ? nowTimeBogota() : '';
  if (tramo) {
    const owner = openDay;
    if (owner) {
      ensure(owner.status === CASH_CREATED && owner.dayClosedAt == null, 'El día ya fue cerrado.', 409, 'CONFLICT');
      const current = await activeSegments(db, owner.id);
      ensure(current.length < DAY_MAX_SEGMENTS, 'Este día ya tiene los dos arqueos.', 409, 'CONFLICT');
      ensure(tramo === 'cierre' || current.length + 1 < DAY_MAX_SEGMENTS, 'El último arqueo del día es el cierre de caja.', 409, 'CONFLICT');
      const previous = current[current.length - 1];
      ensure(!previous || isLaterBusinessTime(previous.timeLabel, recordedAt), 'El cierre debe ser posterior al arqueo anterior.', 409, 'CONFLICT');
      const submitted = { ...segmentBody, kind: tramo, sequence: current.length + 1, timeLabel: recordedAt, declaredTime, status: CASH_CREATED, createdAt: nowIso() };
      if (segmentDraft) await db.cashSegment.update({ where: { id: segmentDraft.id }, data: submitted });
      else await db.cashSegment.create({ data: { id: hexId(), cashId: owner.id, ...submitted } });
      for (const expense of pending) {
        await db.expense.update({ where: { id: expense.id }, data: { cashId: owner.id } });
      }
      if (draft) await db.cashClosing.delete({ where: { id: draft.id } });
      if (tramo === 'cierre') await db.cashClosing.update({ where: { id: owner.id }, data: { dayClosedAt: nowIso() } });
      const { day: savedOwner, segments } = await recalcDay(db, owner.id);
      const serializedOwner = serializeCash(savedOwner, { segments });
      await writeAudit(db, user, 'cash.segment.add', serializedOwner, serializeCash(owner), {
        reason: `${tramo} ${recordedAt}${draft ? ' · borrador anterior consumido' : ''}`,
        field: 'segments',
        newValue: tramo,
      });
      return serializedOwner;
    }
  }
  await assertUniqueShift(db, String(data.branch), day, cashierId, shift, draft?.id);
  let saved;
  if (draft) {
    saved = await updateCashVersioned(db, draft.id, draft.version, payload);
  } else {
    saved = await db.cashClosing.create({
      data: { id: hexId(), createdAt: nowIso(), version: 1, closingKind: tramo ? 'day' : 'legacy', ...payload },
    });
  }
  if (tramo) {
    saved = await db.cashClosing.update({
      where: { id: saved.id },
      data: { closingKind: 'day', dayClosedAt: tramo === 'cierre' ? nowIso() : null },
    });
  }
  let segments: Awaited<ReturnType<typeof db.cashSegment.findMany>> = [];
  if (tramo) {
    const created = await db.cashSegment.create({
      data: { id: hexId(), cashId: saved.id, ...segmentBody, kind: tramo, sequence: 1, timeLabel: recordedAt, declaredTime, status: CASH_CREATED, createdAt: nowIso() },
    });
    segments = [created];
  }
  for (const expense of pending) {
    await db.expense.update({ where: { id: expense.id }, data: { cashId: saved.id } });
  }
  const serialized = serializeCash(saved, { segments });
  await writeAudit(db, user, 'cash.create', {
    ...serialized,
    notify_user_ids: submitCreatedByRole === 'cajero' ? undefined : [cashierId],
  }, draft ? serializeCash(draft) : null, {
    previousStatus: draft?.status ?? null,
    newStatus: CASH_CREATED,
    reason: submitCreationReason,
  });
  return serialized;
}

export async function reviewCash(db: DbClient, user: AuthUser, id: string, data: Record<string, unknown>) {
  requirePermission(user, 'review_reconciliation');
  const item = await getCashRecord(db, user, id);
  await lockBranchDay(db, item.branch, item.date);
  const before = serializeCash(item);
  ensureMoneyEditable(item.status);
  if (item.status === CASH_REVIEWED) {
    ensure(user.role === 'superadmin', 'Este cuadre ya fue revisado.', 409, 'CONFLICT');
  } else {
    ensure(
      user.role === 'superadmin' || (inAdminQueue(item) && item.status !== CASH_ADMIN_CORRECTION),
      'Este cuadre no está en revisión administrativa.',
      409,
      'CONFLICT',
    );
    ensure(item.status !== CASH_DRAFT, 'Envía el borrador antes de revisarlo.', 409, 'CONFLICT');
  }
  const open = await db.correctionRequest.findMany({ where: { cashId: id, status: { in: [...CORRECTION_BLOCKING] } } });
  const unanswered = open.filter((row) => row.status === 'Abierta' || row.status === 'Leída');
  ensure(!unanswered.length, 'Hay solicitudes de corrección abiertas. Espéralas o cancélalas antes de enviar a Tesorería.', 409, 'CONFLICT');
  const salesAlreadySent = salesLockedForReview(item.sales, user.role);
  if (salesAlreadySent) {
    const incomingEvidence = typeof data.evidence === 'string' ? data.evidence.trim() : '';
    ensure(!incomingEvidence, 'Las ventas ya fueron enviadas. Solo Tesorería puede pedir una corrección.', 409, 'CONFLICT');
  }
  if (item.closingKind === 'day') return reviewDaySegment(db, user, item, data, before, open.length > 0);
  const sales = salesAlreadySent ? Number(item.sales) : money(data.sales);
  const declared = Number(item.declared);
  const difference = declared - sales;
  const uploadedEvidence = salesAlreadySent ? null : await validateEvidence(db, user, data.evidence, item.branch, false);
  const categories = salesAlreadySent
    ? (item.salesCategories as Prisma.InputJsonValue | null)
    : (Array.isArray(data.categories) ? data.categories as Prisma.InputJsonValue : []);
  const saved = await updateCashVersioned(db, id, readVersion(data) ?? item.version, {
    sales: BigInt(sales),
    salesMode: salesAlreadySent ? item.salesMode : (typeof data.sales_mode === 'string' ? data.sales_mode : 'total'),
    salesCategories: categories ?? [],
    difference: BigInt(difference),
    calculatedDifference: BigInt(difference),
    reviewNotes: salesAlreadySent ? (item.reviewNotes || 'Revisión reenviada a tesorería.') : text(data.notes, 'Observación de revisión'),
    salesEvidence: uploadedEvidence ?? item.salesEvidence,
    status: CASH_REVIEWED,
    reviewer: user.id,
    reviewedAt: nowIso(),
    reviewReturnTo: 'treasury',
  });
  if (open.length) {
    await db.correctionRequest.updateMany({
      where: { cashId: id, status: { in: [...CORRECTION_BLOCKING] } },
      data: { status: 'Resuelta', resolvedAt: nowIso() },
    });
  }
  const serialized = serializeCash(saved);
  await writeAudit(db, user, 'cash.review', serialized, before, {
    previousStatus: item.status,
    newStatus: CASH_REVIEWED,
    reason: String(data.notes ?? ''),
  });
  return serialized;
}

/** La venta se registra por arqueo; el día pasa a Tesorería solo con el cierre enviado y todas las ventas. */
async function reviewDaySegment(
  db: DbClient,
  user: AuthUser,
  item: CashClosing,
  data: Record<string, unknown>,
  before: SerializedCash,
  hasBlockingCorrections: boolean,
) {
  const segmentId = typeof data.segment_id === 'string' ? data.segment_id : '';
  ensure(segmentId, 'Indica el arqueo al que corresponde la venta.', 400, 'BAD_REQUEST');
  assertCashVersion(item.version, data);
  const segment = await db.cashSegment.findFirst({ where: { id: segmentId, cashId: item.id, status: { not: CASH_DRAFT } } });
  ensure(segment, 'Arqueo no encontrado.', 404);
  const incomingEvidence = typeof data.evidence === 'string' ? data.evidence.trim() : '';
  if (segment.sales == null) {
    const sales = money(data.sales);
    const salesEvidence = await validateEvidence(db, user, data.evidence, item.branch, false);
    await db.cashSegment.update({
      where: { id: segment.id },
      data: {
        sales: BigInt(sales),
        difference: BigInt(Number(segment.declared) - sales),
        reviewNotes: typeof data.notes === 'string' ? data.notes.slice(0, 1000) : segment.reviewNotes,
        salesEvidence: salesEvidence ?? segment.salesEvidence,
        status: CASH_REVIEWED,
      },
    });
  } else {
    ensure(!incomingEvidence, 'La venta de este arqueo ya fue enviada.', 409, 'CONFLICT');
  }
  const { day, segments } = await recalcDay(db, item.id);
  const ready = day.dayClosedAt != null && segments.length > 0 && segments.every((row) => row.sales != null);
  if (!ready) {
    ensure(segment.sales == null, 'La venta de este arqueo ya fue enviada.', 409, 'CONFLICT');
    const partial = serializeCash(day, { segments });
    await writeAudit(db, user, 'cash.review', partial, before, {
      previousStatus: item.status,
      newStatus: item.status,
      reason: `Venta del arqueo ${segment.sequence}`,
      field: 'sales',
    });
    return partial;
  }
  const notes = typeof data.notes === 'string' && data.notes.trim() ? data.notes.trim().slice(0, 1000) : null;
  const saved = await updateCashVersioned(db, item.id, day.version, {
    salesMode: 'total',
    salesCategories: [],
    reviewNotes: notes ?? item.reviewNotes ?? 'Arqueos del día revisados.',
    status: CASH_REVIEWED,
    reviewer: user.id,
    reviewedAt: nowIso(),
    reviewReturnTo: 'treasury',
  });
  if (hasBlockingCorrections) {
    await db.correctionRequest.updateMany({
      where: { cashId: item.id, status: { in: [...CORRECTION_BLOCKING] } },
      data: { status: 'Resuelta', resolvedAt: nowIso() },
    });
  }
  const serialized = serializeCash(saved, { segments });
  await writeAudit(db, user, 'cash.review', serialized, before, {
    previousStatus: item.status,
    newStatus: CASH_REVIEWED,
    reason: notes ?? `Venta del arqueo ${segment.sequence}`,
  });
  return serialized;
}

export async function confirmCash(db: DbClient, user: AuthUser, id: string, data: Record<string, unknown>) {
  requirePermission(user, 'confirm_treasury_reconciliation');
  const item = await getCashRecord(db, user, id);
  await lockBranchDay(db, item.branch, item.date);
  const before = serializeCash(item);
  ensure(inTreasuryQueue(item) || item.status === CASH_REVIEWED, 'Primero debe revisar el administrador; un cuadre confirmado no puede volver a confirmarse.', 409, 'CONFLICT');
  const open = await db.correctionRequest.count({
    where: { cashId: id, status: { in: [...CORRECTION_OPEN] } },
  });
  ensure(!open, 'No se puede confirmar con solicitudes de corrección abiertas.', 409, 'CONFLICT');
  ensure(item.sales != null, 'Falta la venta del sistema. El administrador debe registrarla antes de confirmar.', 409, 'CONFLICT');
  const daySegments = item.closingKind === 'day' ? await activeSegments(db, id) : [];
  if (item.closingKind === 'day') {
    ensure(item.dayClosedAt != null, 'El día aún no tiene el cierre de caja.', 409, 'CONFLICT');
    ensure(daySegments.length > 0 && daySegments.every((row) => row.sales != null), 'Falta la venta de un arqueo del día.', 409, 'CONFLICT');
  }
  const reviews = item.closingKind === 'day'
    ? dayTransferReviews(daySegments)
    : parseTransferReviews(item.transferReviews, item.transferEvidence);
  const pendingTransfers = pendingTransferCount(reviews);
  const exception = typeof data.transfer_exception_reason === 'string' ? data.transfer_exception_reason.trim() : '';
  if (pendingTransfers > 0) {
    ensure(exception.length > 0, 'No se puede confirmar con transferencias pendientes, salvo una excepción autorizada y justificada.', 409, 'CONFLICT');
  }
  ensure(!rejectedTransfersNeedCharge(reviews), 'Hay transferencias que no entraron al banco sin definir si se descuentan al cajero o las asume la empresa.', 409, 'CONFLICT');
  const action = typeof data.difference_action === 'string' ? data.difference_action : 'confirm';
  ensure(action === 'confirm' || action === 'correct', 'Selecciona confirmar o corregir la diferencia.');
  const salesCents = Number(item.sales);
  const declaredCents = Number(item.declared);
  const calculated = declaredCents - salesCents;
  let actual = calculated;
  let reason: string | null = null;
  if (action === 'correct') {
    actual = signedMoney(data.real_difference);
    reason = text(data.correction_reason, 'Motivo de la corrección');
  }
  const treasurySales = Array.isArray(data.treasury_sales)
    ? posSalesFromTreasury(parseSalesCategories(data.treasury_sales))
    : cashierPosReported({
      cash: Number(item.cashAmount),
      card: Number(item.card),
      transfer: Number(item.transfer),
      expenses: Number(item.expensesAmount),
    });
  ensure(
    !treasurySalesExceedSystem(treasurySales, item.sales == null ? null : Number(item.sales)),
    'La suma de efectivo, datáfono y transferencias no puede superar el total de ventas del sistema.',
    409,
    'CONFLICT',
  );
  const split = treasuryChargeSummary({
    generalDiffCents: actual,
    fakeCashierCents: cashierTransferChargeCents(reviews),
    fakeCompanyCents: companyTransferAssumeCents(reviews),
  });
  const discount = split.cashierCents;
  const notes = typeof data.notes === 'string' ? data.notes.trim().slice(0, 1000) : '';
  const saved = await updateCashVersioned(db, id, readVersion(data) ?? item.version, {
    treasuryNotes: notes || 'Confirmado por tesorería.',
    discountEvidence: await validateEvidence(db, user, data.evidence, item.branch, false),
    status: CASH_CONFIRMED,
    confirmedBy: user.id,
    confirmedAt: nowIso(),
    discountCents: BigInt(discount),
    calculatedDifference: BigInt(calculated),
    difference: BigInt(actual),
    correctionReason: reason,
    treasurySales: JSON.parse(JSON.stringify(treasurySales)) as Prisma.InputJsonValue,
    treasuryExceptionReason: exception || item.treasuryExceptionReason,
  });
  await db.correctionRequest.updateMany({
    where: { cashId: id, status: { in: [...CORRECTION_BLOCKING] } },
    data: { status: 'Resuelta', resolvedAt: nowIso() },
  });
  const serialized = serializeCash(saved);
  await writeAudit(db, user, 'cash.confirm', serialized, before, {
    previousStatus: item.status,
    newStatus: CASH_CONFIRMED,
    reason: reason ?? String(data.notes ?? ''),
    previousValue: String(calculated),
    newValue: String(actual),
    field: 'difference',
  });
  return serialized;
}

export async function saveTreasurySales(db: DbClient, user: AuthUser, id: string, data: Record<string, unknown>) {
  requirePermission(user, 'confirm_treasury_reconciliation');
  const item = await getCashRecord(db, user, id);
  ensure(inTreasuryQueue(item) || item.status === CASH_REVIEWED, 'El cuadre no está en revisión de Tesorería.', 409, 'CONFLICT');
  const categories = posSalesFromTreasury(parseSalesCategories(data.treasury_sales));
  ensure(
    !treasurySalesExceedSystem(categories, item.sales == null ? null : Number(item.sales)),
    'La suma de efectivo, datáfono y transferencias no puede superar el total de ventas del sistema.',
    409,
    'CONFLICT',
  );
  const saved = await updateCashVersioned(db, id, readVersion(data) ?? item.version, {
    treasurySales: JSON.parse(JSON.stringify(categories)) as Prisma.InputJsonValue,
  });
  const serialized = serializeCash(saved);
  await writeAudit(db, user, 'cash.treasury_sales', serialized, serializeCash(item), {
    field: 'treasury_sales',
    reason: 'Ventas del sistema registradas por Tesorería',
  });
  return serialized;
}

/**
 * Tesorería decide, por cada devolución, si afecta o no. Las que afectan se
 * restan a la venta del sistema y se recalcula la diferencia del cuadre.
 * data.decisions: Array<{ id: string; affects: boolean | null }>.
 */
export async function setDevolucionesAffects(db: DbClient, user: AuthUser, id: string, data: Record<string, unknown>) {
  requirePermission(user, 'confirm_treasury_reconciliation');
  const item = await getCashRecord(db, user, id);
  ensure(inTreasuryQueue(item) || item.status === CASH_REVIEWED, 'El cuadre no está en revisión de Tesorería.', 409, 'CONFLICT');

  const current = parseDevolucionesStored(item.devoluciones);
  const decisions = Array.isArray(data.decisions) ? data.decisions : [];
  const byId = new Map<string, boolean | null>();
  for (const d of decisions) {
    if (!d || typeof d !== 'object') continue;
    const r = d as Record<string, unknown>;
    if (typeof r.id !== 'string') continue;
    byId.set(r.id, r.affects === true ? true : r.affects === false ? false : null);
  }
  const next: Devolucion[] = current.map((dev) => (byId.has(dev.id) ? { ...dev, affects: byId.get(dev.id)! } : dev));

  const sales = item.sales == null ? null : Number(item.sales);
  const declared = Number(item.declared);
  const efectiva = ventaEfectiva(sales, next);
  const difference = efectiva == null ? null : declared - efectiva;

  const saved = await updateCashVersioned(db, id, readVersion(data) ?? item.version, {
    devoluciones: JSON.parse(JSON.stringify(next)) as Prisma.InputJsonValue,
    difference: difference == null ? null : BigInt(difference),
  });
  const serialized = serializeCash(saved);
  await writeAudit(db, user, 'cash.devoluciones', serialized, serializeCash(item), {
    field: 'devoluciones',
    reason: `Devoluciones que afectan: ${formatCount(sumAfectan(next))}`,
  });
  return serialized;
}

function formatCount(cents: number): string {
  return `$${Math.round(cents / 100).toLocaleString('es-CO')}`;
}

export async function overrideCashState(db: DbClient, user: AuthUser, id: string, data: Record<string, unknown>) {
  requirePermission(user, 'override_reconciliation_state');
  const item = await getCashRecord(db, user, id);
  const next = String(data.status ?? '');
  ensure((CASH_STATUSES as readonly string[]).includes(next), 'Estado inválido.');
  ensure(next !== CASH_CONFIRMED, 'Solo Tesorería confirma un cuadre.', 409, 'CONFLICT');
  ensure(next !== CASH_CANCELLED, 'Para anular un cuadre usa «Anular cuadre».', 409, 'CONFLICT');
  ensure(overrideAllowed(item.status, next), `Un cuadre en «${item.status}» no puede pasar a «${next}».`, 409, 'CONFLICT');
  if (next === CASH_REVIEWED) {
    const dayReady = item.closingKind !== 'day' || item.dayClosedAt != null;
    ensure(item.sales != null && dayReady, 'El cuadre no tiene la venta completa; no puede pasar a Revisado.', 409, 'CONFLICT');
  }
  const reason = text(data.reason, 'Motivo del cambio de estado');
  ensure(data.confirm === true, 'Confirma el cambio de estado.');
  const saved = await updateCashVersioned(db, id, readVersion(data) ?? item.version, { status: next });
  const serialized = serializeCash(saved);
  await writeAudit(db, user, 'cash.override_state', serialized, serializeCash(item), {
    previousStatus: item.status,
    newStatus: next,
    reason,
  });
  return serialized;
}

export async function revertConfirmedCash(db: DbClient, user: AuthUser, id: string, data: Record<string, unknown>) {
  requirePermission(user, 'revert_confirmed_cash');
  const item = await getCashRecord(db, user, id);
  const next = revertConfirmedStatus(item.status);
  const reason = text(data.reason, 'Motivo');
  ensure(data.confirm === true, 'Confirma que quieres revertir la confirmación.');
  const saved = await updateCashVersioned(db, id, readVersion(data) ?? item.version, {
    status: next,
    reviewReturnTo: 'treasury',
    confirmedBy: null,
    confirmedAt: null,
  });
  const serialized = serializeCash(saved);
  await writeAudit(db, user, 'cash.revert_confirmation', serialized, serializeCash(item), {
    previousStatus: item.status,
    newStatus: next,
    reason,
  });
  return serialized;
}

export async function importSales(db: DbClient, user: AuthUser, data: Record<string, unknown>) {
  requireRole(user, ['administrador']);
  const content = text(data.csv, 'Contenido CSV', 500000);
  const firstLine = content.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = firstLine.includes(';') ? ';' : ',';
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim());
  ensure(lines.length >= 2, 'El CSV requiere fecha,sede,cajero_uid,jornada,ventas.');
  const headers = (lines[0] ?? '').split(delimiter).map((item) => item.trim());
  ensure(['fecha', 'sede', 'cajero_uid', 'jornada', 'ventas'].every((name) => headers.includes(name)), 'El CSV requiere fecha,sede,cajero_uid,jornada,ventas.');
  const rows = lines.slice(1);
  ensure(rows.length >= 1 && rows.length <= 500, 'Carga entre 1 y 500 filas.');
  const available = await listCash(db, user);
  const seen = new Set<string>();
  let reviewed = 0;
  for (const [offset, line] of rows.entries()) {
    const values = line.split(delimiter);
    const record = Object.fromEntries(headers.map((header, index) => [header, values[index] ?? '']));
    const row = offset + 2;
    const dayWithArqueos = available.some((item) => (
      item.closingKind === 'day'
      && item.date === record.fecha
      && item.branch === record.sede
      && item.cashier === record.cajero_uid
    ));
    ensure(!dayWithArqueos, `Fila ${row}: Este día tiene arqueos; carga la venta por arqueo.`, 409, 'CONFLICT');
    const sales = copTextToCents(record.ventas);
    ensure(sales != null, `Fila ${row}: escribe las ventas en pesos sin decimales, por ejemplo 150000 o 150.000.`);
    const matches = available.filter(
      (item) =>
        item.date === record.fecha &&
        item.branch === record.sede &&
        item.cashier === record.cajero_uid &&
        item.shift === record.jornada,
    );
    ensure(matches.length === 1, `Fila ${row}: no existe un cuadre accesible para esa combinación.`);
    const item = matches[0];
    ensure(item && !seen.has(item.id), `Fila ${row}: cuadre repetido en el archivo.`);
    seen.add(item.id);
    await reviewCash(db, user, item.id, { sales: String(sales / 100), notes: record.observacion || 'Ventas importadas desde CSV.', version: item.version });
    reviewed += 1;
  }
  return { reviewed };
}

export async function listSerializedOwnDrafts(db: DbClient, user: AuthUser) {
  const rows = await listOwnDrafts(db, user);
  return rows.map((row) => serializeCash(row));
}

export async function listSerializedCash(db: DbClient, user: AuthUser, query?: Parameters<typeof listCash>[2]) {
  const rows = await listCash(db, user, query);
  const segments = rows.length
    ? await db.cashSegment.findMany({
      where: { cashId: { in: rows.map((row) => row.id) }, status: { not: CASH_DRAFT } },
      orderBy: [{ sequence: 'asc' }, { createdAt: 'asc' }],
    })
    : [];
  return rows.map((row) => serializeCash(row, {
    segments: segments.filter((item) => item.cashId === row.id),
  }));
}

export async function getSerializedCash(db: DbClient, user: AuthUser, id: string) {
  const detail = await getCashDetail(db, user, id);
  return serializeCash(detail.row, {
    corrections: detail.corrections,
    fieldCorrections: detail.fieldCorrections,
    people: detail.people,
    segments: detail.segments,
  });
}

async function expenseLocked(db: DbClient, cashId: string | null): Promise<boolean> {
  if (!cashId) return false;
  const cash = await db.cashClosing.findUnique({ where: { id: cashId }, select: { status: true } });
  return cash?.status === CASH_CONFIRMED;
}

async function refreshCashExpenses(db: DbClient, user: AuthUser, cashId: string) {
  const cash = await getCashRecord(db, user, cashId);
  await lockBranchDay(db, cash.branch, cash.date);
  ensureMoneyEditable(cash.status);
  if (cash.closingKind === 'day') {
    await syncDayExpenses(db, cashId);
    await recalcDay(db, cashId);
    return;
  }
  const linked = await db.expense.findMany({ where: { cashId } });
  const expenses = linked.reduce((sum, row) => sum + Number(row.amountCents), 0);
  const declared = declaredFrom(Number(cash.cashAmount), Number(cash.card), Number(cash.transfer), expenses, Number(cash.opening));
  const sales = cash.sales == null ? null : Number(cash.sales);
  await updateCashVersioned(db, cash.id, cash.version, {
    expensesAmount: BigInt(expenses),
    declared: BigInt(declared),
    expenseIds: linked.map((row) => row.id),
    ...(sales == null ? {} : { difference: BigInt(declared - sales), calculatedDifference: BigInt(declared - sales) }),
  });
}

export async function updateExpense(db: DbClient, user: AuthUser, id: string, data: Record<string, unknown>) {
  const item = await getExpenseRecord(db, user, id);
  ensure(!(await expenseLocked(db, item.cashId)), 'Este gasto ya está en un cuadre confirmado.', 409, 'CONFLICT');
  ensure(item.cashier === user.id || user.role === 'superadmin', 'Solo puedes editar tus gastos.', 403, 'FORBIDDEN');
  const before = serializeExpense(item);
  const amount = data.amount == null ? Number(item.amountCents) : money(data.amount);
  ensure(amount > 0, 'El gasto debe ser mayor que cero.');
  const saved = await db.expense.update({
    where: { id },
    data: {
      amountCents: BigInt(amount),
      reason: data.reason == null ? item.reason : text(data.reason, 'Motivo del gasto'),
      merchant: data.merchant == null ? item.merchant : text(data.merchant, 'Lugar de compra', 200),
    },
  });
  if (item.cashId) await refreshCashExpenses(db, user, item.cashId);
  const serialized = serializeExpense(saved);
  await writeAudit(db, user, 'expense.update', serialized, before, { field: 'expenses', reason: 'Gasto corregido antes de confirmar el cuadre' });
  return serialized;
}

export async function deleteExpense(db: DbClient, user: AuthUser, id: string) {
  const item = await getExpenseRecord(db, user, id);
  const before = serializeExpense(item);
  const locked = await expenseLocked(db, item.cashId);
  ensure(!locked, 'Este gasto está en un cuadre confirmado. Revierte la confirmación antes de eliminarlo.', 409, 'CONFLICT');
  if (!hasPermission(user, 'delete_expense')) {
    requirePermission(user, 'delete_unlinked_expense');
    ensure(item.cashier === user.id, 'Solo puedes eliminar tus gastos que aún no están confirmados.', 403, 'FORBIDDEN');
  }
  if (item.cashId) {
    await db.expense.delete({ where: { id } });
    await refreshCashExpenses(db, user, item.cashId);
  } else {
    await db.expense.delete({ where: { id } });
  }
  await writeAudit(db, user, 'expense.delete', { id, status: 'Eliminado' }, before, {
    field: 'expenses',
    reason: item.cashId ? 'Gasto eliminado por administrador del sistema' : 'Gasto sin cuadre eliminado',
  });
  return { ok: true };
}

export async function replaceExpenseEvidence(db: DbClient, user: AuthUser, id: string, data: Record<string, unknown>) {
  requirePermission(user, 'replace_expense_evidence');
  const item = await getExpenseRecord(db, user, id);
  const before = serializeExpense(item);
  const evidence = await validateEvidence(db, user, data.evidence, item.branch, true);
  ensure(evidence && evidence !== item.evidence, 'Adjunta una foto nueva de esta sede.');
  const saved = await db.expense.update({ where: { id }, data: { evidence } });
  const serialized = serializeExpense(saved);
  await writeAudit(db, user, 'expense.evidence', serialized, before, {
    field: 'evidence',
    previousValue: item.evidence,
    newValue: evidence,
    reason: 'Foto del gasto reemplazada por administrador del sistema',
  });
  return serialized;
}

export async function deleteTransferEvidence(db: DbClient, user: AuthUser, cashId: string, evidenceId: string) {
  requirePermission(user, 'delete_transfer_evidence');
  const cash = await getCashRecord(db, user, cashId);
  await lockBranchDay(db, cash.branch, cash.date);
  ensureMoneyEditable(cash.status);
  if (cash.closingKind === 'day') return deleteDayTransferEvidence(db, user, cash, evidenceId);
  const ids = asStringArray(cash.transferEvidence);
  ensure(ids.includes(evidenceId), 'Esa foto no está en las transferencias de este cuadre.', 404);
  const reviews = parseTransferReviews(cash.transferReviews, ids);
  const removed = reviews.find((row) => row.evidenceId === evidenceId);
  const transfer = transferAfterRemovingPhoto(Number(cash.transfer), removed?.declaredCents ?? removed?.amountCents);
  const expenses = Number(cash.expensesAmount);
  const declared = declaredFrom(Number(cash.cashAmount), Number(cash.card), transfer, expenses, Number(cash.opening));
  const sales = cash.sales == null ? null : Number(cash.sales);
  const saved = await updateCashVersioned(db, cash.id, cash.version, {
    transfer: BigInt(transfer),
    transferEvidence: ids.filter((id) => id !== evidenceId),
    transferReviews: JSON.parse(JSON.stringify(reviews.filter((row) => row.evidenceId !== evidenceId))) as Prisma.InputJsonValue,
    declared: BigInt(declared),
    ...(sales == null ? {} : { difference: BigInt(declared - sales), calculatedDifference: BigInt(declared - sales) }),
  });
  const serialized = serializeCash(saved);
  await writeAudit(db, user, 'cash.transfer_evidence.delete', serialized, serializeCash(cash), {
    field: 'transfer_evidence',
    previousValue: evidenceId,
    reason: 'Foto de transferencia eliminada por administrador del sistema',
  });
  return serialized;
}

async function deleteDayTransferEvidence(db: DbClient, user: AuthUser, cash: CashClosing, evidenceId: string) {
  const segments = await activeSegments(db, cash.id);
  const owner = segmentOwningTransfer(segments, evidenceId, asStringArray(cash.transferEvidence));
  ensure(owner, 'Esa foto no está en las transferencias de este cuadre.', 404);
  const ids = asStringArray(owner.transferEvidence);
  const reviews = parseTransferReviews(owner.transferReviews, ids);
  const removed = reviews.find((row) => row.evidenceId === evidenceId);
  await db.cashSegment.update({
    where: { id: owner.id },
    data: {
      ...segmentMoneyPatch(owner, { transfer: transferAfterRemovingPhoto(Number(owner.transfer), removed?.declaredCents ?? removed?.amountCents) }),
      transferEvidence: ids.filter((id) => id !== evidenceId),
      transferReviews: JSON.parse(JSON.stringify(reviews.filter((row) => row.evidenceId !== evidenceId))) as Prisma.InputJsonValue,
    },
  });
  const { day, segments: fresh } = await recalcDay(db, cash.id);
  const serialized = serializeCash(day, { segments: fresh });
  await writeAudit(db, user, 'cash.transfer_evidence.delete', serialized, serializeCash(cash), {
    field: 'transfer_evidence',
    previousValue: evidenceId,
    reason: `Foto de transferencia del arqueo ${owner.sequence} eliminada por administrador del sistema`,
  });
  return serialized;
}

export async function listSerializedExpenses(db: DbClient, user: AuthUser) {
  const rows = await listExpenses(db, user);
  const cashIds = [...new Set(rows.flatMap((row) => row.cashId ? [row.cashId] : []))];
  const closings = cashIds.length
    ? await db.cashClosing.findMany({ where: { id: { in: cashIds } }, select: { id: true, status: true } })
    : [];
  const confirmed = new Set(closings.filter((row) => row.status === CASH_CONFIRMED).map((row) => row.id));
  return rows.map((row) => ({ ...serializeExpense(row), locked: Boolean(row.cashId && confirmed.has(row.cashId)) }));
}

export { jsonClone };
