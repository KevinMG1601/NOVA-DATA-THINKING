import { Prisma, type CashClosing, type CashSegment } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import { lockBranchDay } from '../../shared/access.js';
import { inAdminQueue, inCashierCorrection, inTreasuryQueue, statusAfterCorrectionRequests } from '../../shared/cash-status.js';
import { hexId, nowIso, text, validDate } from '../../shared/dates.js';
import { cashShiftConflict } from '../../shared/shifts.js';
import { ensure } from '../../shared/errors.js';
import { computeDeclared, denominationTotalCents, money } from '../../shared/money.js';
import { requirePermission } from '../../shared/permissions.js';
import { asStringArray, parsePosEvidenceIds } from '../../shared/serialize.js';
import {
  CASH_ADMIN_CORRECTION,
  CASH_CASHIER_CORRECTION,
  CASH_CONFIRMED,
  CASH_DRAFT,
  CASH_CORRECTIONS_PENDING,
  CORRECTION_OPEN,
  CASH_CREATED,
  CASH_RESUBMITTED,
  CASH_REVIEWED,
  type AuthUser,
} from '../../shared/types.js';
import { writeAudit } from '../audit/audit.service.js';
import { validateEvidence, validatePhoto } from '../evidence/evidence.service.js';
import { readCashPhotoLimits } from '../system/cash-photo-limits.js';
import { cardPhotoLimitMessage, jsonOrNull, notesEvidenceLimitMessage, parseDenominations, transferPhotoLimitMessage, uniqueEvidenceIds } from './cash-input.js';
import { cashEditGate, ensureMoneyEditable } from './superadmin-cash.js';
import { assertCashVersion, readVersion, updateCashVersioned } from './cash-version.js';
import {
  CORRECTION_FIELD_IDS,
  CORRECTION_REASONS,
  appendUniqueIds,
  correctionIncludes,
  fieldDef,
  snapshotValues,
  splitCorrectionFields,
  type CorrectionOwner,
} from './correction-fields.js';
import { getCashDetail, getCashRecord } from './cuadre.repository.js';
import { segmentOwningTransfer } from './day-segments.js';
import { serializeCash, serializeCorrection, type SerializedCash } from './cuadre.serializer.js';
import { applyTransferReview, confirmPendingTransfers, parseTransferReviews, type AppliedTransferReview } from './transfer-reviews.js';
import { activeSegments, dayTransferReviews, findActiveSegment, recalcDay, segmentMoneyPatch, syncDayExpenses } from './day-recalc.js';

function recordView(row: {
  cashAmount: bigint;
  card: bigint;
  transfer: bigint;
  expensesAmount: bigint;
  declared: bigint;
  denominations: unknown;
  notes: string | null;
  evidence: string | null;
  cardEvidence: unknown;
  posEvidence: string | null;
  transferEvidence: unknown;
  sales: bigint | null;
  salesCategories: unknown;
  reviewNotes: string | null;
  salesEvidence: string | null;
  discountCents: bigint | null;
}): Record<string, unknown> {
  return {
    cash: Number(row.cashAmount),
    card: Number(row.card),
    transfer: Number(row.transfer),
    expenses: Number(row.expensesAmount),
    declared: Number(row.declared),
    denominations: row.denominations,
    notes: row.notes,
    evidence: row.evidence,
    card_evidence: row.cardEvidence,
    pos_evidence: row.posEvidence,
    transfer_evidence: row.transferEvidence,
    sales: row.sales == null ? null : Number(row.sales),
    sales_categories: row.salesCategories,
    review_notes: row.reviewNotes,
    sales_evidence: row.salesEvidence,
    discounts: row.discountCents == null ? null : Number(row.discountCents),
  };
}

function parseFieldIds(value: unknown): string[] {
  ensure(Array.isArray(value) && value.length > 0, 'Selecciona los campos que deben corregirse.');
  const ids = value.filter((item): item is string => typeof item === 'string' && CORRECTION_FIELD_IDS.includes(item));
  ensure(ids.length > 0, 'Selecciona campos válidos para corregir.');
  return [...new Set(ids)];
}

/** Solo recalcula difference si cambiaron montos/ventas; un cambio de fecha no pisa el ajuste de tesorería. */
export function shouldRecalculateCashDifference(changedFields: string[]): boolean {
  return changedFields.some((field) => ['cash', 'card', 'transfer', 'denominations', 'sales'].includes(field));
}

export async function requestCorrections(db: DbClient, user: AuthUser, cashId: string, data: Record<string, unknown>) {
  const item = await getCashRecord(db, user, cashId);
  await lockBranchDay(db, item.branch, item.date);
  ensure(item.status !== CASH_CONFIRMED, 'Un cuadre confirmado no se modifica sin permiso.', 409, 'CONFLICT');
  const origin = inTreasuryQueue(item) || user.role === 'tesoreria' ? 'treasury' as const : 'admin' as const;
  if (origin === 'admin') {
    requirePermission(user, 'request_cashier_correction');
    ensure(inAdminQueue(item) || item.status === CASH_CREATED, 'El administrador solo puede solicitar corrección durante su revisión.', 409, 'CONFLICT');
  } else {
    requirePermission(user, 'request_cashier_correction');
    ensure(inTreasuryQueue(item) || item.status === CASH_REVIEWED, 'Tesorería solo puede solicitar corrección durante su revisión.', 409, 'CONFLICT');
  }
  const reason = String(data.reason ?? '');
  ensure((CORRECTION_REASONS as readonly string[]).includes(reason), 'Selecciona un motivo válido.');
  const explanation = text(data.explanation, 'Explicación');
  const dueAt = data.due_at ? validDate(data.due_at) : null;
  const fieldIds = parseFieldIds(data.fields);
  const split = splitCorrectionFields(fieldIds);
  const requestedType = data.assignee_type === 'admin' || data.assignee_type === 'cashier' ? data.assignee_type : null;
  const groups: Array<{ type: CorrectionOwner; fields: string[] }> = [];
  if (split.cashier.length && (!requestedType || requestedType === 'cashier')) {
    groups.push({ type: 'cashier', fields: split.cashier });
  }
  if (split.admin.length && (!requestedType || requestedType === 'admin')) {
    groups.push({ type: 'admin', fields: split.admin });
  }
  if (requestedType === 'cashier' && split.admin.length && !split.cashier.length) {
    ensure(false, 'Los campos seleccionados corresponden al administrador.');
  }
  if (requestedType === 'admin' && split.cashier.length && !split.admin.length) {
    ensure(false, 'Los campos seleccionados corresponden al cajero.');
  }
  if (origin === 'admin') {
    ensure(groups.every((group) => group.type === 'cashier'), 'El administrador solo puede solicitar corrección al cajero.');
    requirePermission(user, 'request_cashier_correction');
  }
  if (groups.some((group) => group.type === 'admin')) requirePermission(user, 'request_admin_correction');
  ensure(groups.length > 0, 'Selecciona un responsable y campos para corregir.');

  const evidence = Array.isArray(data.evidence) ? data.evidence : [];
  const evidenceIds: string[] = [];
  for (const key of evidence) {
    const id = await validateEvidence(db, user, key, item.branch, false);
    if (id) evidenceIds.push(id);
  }

  const admins = await db.user.findMany({ where: { role: 'administrador', active: true } });
  const branchAdmin = admins.find((row) => {
    const branches = Array.isArray(row.branches) ? row.branches.filter((item): item is string => typeof item === 'string') : [];
    return branches.includes(item.branch);
  });
  const segment = item.closingKind === 'day' ? await findActiveSegment(db, cashId, data.segment_id) : null;
  const roundId = hexId();
  const created = [];
  const snapshot = recordView(segment ? { ...segment, salesCategories: item.salesCategories, discountCents: item.discountCents } : item);
  for (const group of groups) {
    const assigneeId = group.type === 'cashier'
      ? item.cashier
      : (item.reviewer || branchAdmin?.id || item.createdBy || item.cashier);
    ensure(assigneeId, 'No hay un responsable disponible para esta corrección.');
    if (group.type === 'admin') requirePermission(user, 'request_admin_correction');
    const row = await db.correctionRequest.create({
      data: {
        id: hexId(),
        cashId,
        cashVersion: item.version,
        roundId,
        requesterId: user.id,
        requesterRole: user.role,
        assigneeId,
        assigneeType: group.type,
        origin,
        reason,
        explanation,
        fields: group.fields,
        previousValues: snapshotValues(snapshot, group.fields) as Prisma.InputJsonValue,
        evidence: evidenceIds,
        status: 'Abierta',
        createdAt: nowIso(),
        dueAt,
        segmentId: segment?.id ?? null,
      },
    });
    created.push(row);
  }
  const nextStatus = statusAfterCorrectionRequests(groups.map((group) => group.type), origin);
  const saved = await updateCashVersioned(db, cashId, readVersion(data) ?? item.version, {
    status: nextStatus,
    reviewReturnTo: origin,
  });
  const serialized = serializeCash(saved, { corrections: created });
  for (const row of created) {
    const action = row.assigneeType === 'admin' ? 'cash.correction.admin' : 'cash.correction.cashier';
    await writeAudit(db, user, action, {
      ...serialized,
      id: cashId,
      notify_user_ids: [row.assigneeId],
      correction_id: row.id,
    }, serializeCash(item), {
      reason: explanation,
      previousStatus: item.status,
      newStatus: nextStatus,
      field: (row.fields as string[]).join(','),
    });
  }
  return { cash: serialized, requests: created.map(serializeCorrection) };
}

export async function markCorrectionRead(db: DbClient, user: AuthUser, cashId: string, requestId: string) {
  const row = await db.correctionRequest.findUnique({ where: { id: requestId } });
  ensure(row && row.cashId === cashId, 'Solicitud no encontrada.', 404);
  await getCashRecord(db, user, cashId);
  ensure(row.assigneeId === user.id || user.role === 'superadmin', 'Solo el responsable puede marcarla como leída.', 403, 'FORBIDDEN');
  if (row.status === 'Abierta') {
    const updated = await db.correctionRequest.update({
      where: { id: requestId },
      data: { status: 'Leída', readAt: nowIso() },
    });
    return serializeCorrection(updated);
  }
  return serializeCorrection(row);
}

function editableFieldsFor(user: AuthUser, types: CorrectionOwner[]): Set<string> {
  const { cashier, admin } = splitCorrectionFields(CORRECTION_FIELD_IDS);
  const allowed = new Set<string>();
  if (types.includes('cashier') && (user.role === 'cajero' || user.role === 'superadmin')) {
    cashier.forEach((id) => allowed.add(id));
  }
  if (types.includes('admin') && (user.role === 'administrador' || user.role === 'superadmin')) {
    admin.forEach((id) => allowed.add(id));
  }
  return allowed;
}

/** Arqueo de las solicitudes abiertas que responde este usuario; si hay de varios, se elige con segment_id. */
async function correctionSegment(db: DbClient, cashId: string, mine: Array<{ segmentId: string | null }>, data: Record<string, unknown>) {
  const pointed = [...new Set(mine.flatMap((row) => row.segmentId ? [row.segmentId] : []))];
  const chosen = typeof data.segment_id === 'string' && data.segment_id ? data.segment_id : pointed.length === 1 ? pointed[0] : null;
  ensure(chosen, 'Indica el arqueo que vas a corregir.', 400, 'BAD_REQUEST');
  return findActiveSegment(db, cashId, chosen);
}

type CorrectionSource = Pick<CashSegment,
  'cashAmount' | 'card' | 'transfer' | 'expensesAmount' | 'notesEvidence' | 'evidence' | 'cardEvidence'
  | 'posEvidence' | 'transferEvidence' | 'transferReviews' | 'sales' | 'expenseIds'>;

export async function respondToCorrection(db: DbClient, user: AuthUser, cashId: string, data: Record<string, unknown>) {
  requirePermission(user, 'respond_to_correction');
  const item = await getCashRecord(db, user, cashId);
  await lockBranchDay(db, item.branch, item.date);
  ensureMoneyEditable(item.status);
  const comment = text(data.response_comment, 'Comentario de respuesta');
  const open = await db.correctionRequest.findMany({
    where: { cashId, status: { in: ['Abierta', 'Leída'] } },
  });
  let mine = open.filter((row) => row.assigneeId === user.id || user.role === 'superadmin');
  ensure(mine.length > 0, 'No tienes una solicitud de corrección abierta.', 409, 'CONFLICT');
  const segment = item.closingKind === 'day' ? await correctionSegment(db, cashId, mine, data) : null;
  if (segment) {
    const forSegment = mine.filter((row) => row.segmentId === segment.id || row.segmentId == null);
    ensure(forSegment.length > 0, 'No tienes una solicitud abierta para ese arqueo.', 409, 'CONFLICT');
    mine = forSegment;
  }
  const types = [...new Set(mine.map((row) => row.assigneeType as CorrectionOwner))];
  ensure(
    (types.includes('cashier') && (user.id === item.cashier || user.role === 'superadmin'))
    || (types.includes('admin') && (user.role === 'administrador' || user.role === 'superadmin')),
    'No te corresponde responder esta corrección.',
    403,
    'FORBIDDEN',
  );
  if (segment) assertCashVersion(item.version, data);
  const source: CorrectionSource = segment ?? item;
  const allowed = editableFieldsFor(user, types);
  const requested = mine.flatMap((row) => Array.isArray(row.fields) ? row.fields as string[] : []);
  function assertField(group: string) {
    const related = [group, ...(fieldDef(group)?.aliases ?? [])];
    ensure(
      related.some((id) => allowed.has(id)) && correctionIncludes(requested, group),
      'Ese campo no está habilitado para corrección.',
      403,
      'FORBIDDEN',
    );
  }
  const limits = await readCashPhotoLimits(db);
  const patch: Prisma.CashSegmentUncheckedUpdateInput = {};
  let cash = Number(source.cashAmount);
  let card = Number(source.card);
  let transfer = Number(source.transfer);
  let expenses = Number(source.expensesAmount);
  let sales = source.sales == null ? null : Number(source.sales);
  if (data.denominations != null) {
    assertField('cash');
    const denominations = parseDenominations(data.denominations);
    cash = denominationTotalCents(denominations ?? {});
    patch.denominations = jsonOrNull(denominations);
    patch.cashAmount = BigInt(cash);
  } else if (typeof data.cash === 'string' || typeof data.cash === 'number') {
    assertField('cash');
    cash = money(data.cash);
    patch.cashAmount = BigInt(cash);
  }
  if (typeof data.card === 'string' || typeof data.card === 'number') {
    assertField('card');
    card = money(data.card);
    patch.card = BigInt(card);
  }
  if (typeof data.transfer === 'string' || typeof data.transfer === 'number') {
    assertField('transfer');
    transfer = money(data.transfer);
    patch.transfer = BigInt(transfer);
  }
  if (typeof data.notes === 'string' && requested.includes('notes')) {
    patch.notes = data.notes.slice(0, 1000);
  }
  if (Array.isArray(data.notes_evidence) && data.notes_evidence.length) {
    assertField('notes');
    const incoming = uniqueEvidenceIds(data.notes_evidence, limits.notes, notesEvidenceLimitMessage(limits.notes));
    const ids: string[] = [];
    for (const photo of incoming) {
      const validated = await validateEvidence(db, user, photo, item.branch, false);
      if (validated) ids.push(validated);
    }
    const next = appendUniqueIds(asStringArray(source.notesEvidence), ids);
    ensure(next.length <= limits.notes, notesEvidenceLimitMessage(limits.notes));
    patch.notesEvidence = next;
  }
  if (typeof data.review_notes === 'string' && requested.includes('review_notes')) {
    patch.reviewNotes = data.review_notes.slice(0, 1000);
  }
  if (data.sales != null && requested.includes('sales')) {
    sales = money(data.sales);
    patch.sales = BigInt(sales);
  }
  const addedCard = [
    ...(Array.isArray(data.card_evidence) ? data.card_evidence : []),
    ...(typeof data.evidence === 'string' && data.evidence ? [data.evidence] : []),
  ].filter((id): id is string => typeof id === 'string' && Boolean(id));
  if (addedCard.length) {
    assertField('card');
    const ids: string[] = [];
    for (const photo of addedCard) ids.push(await validatePhoto(db, user, photo, item.branch));
    const previous = [source.evidence, ...asStringArray(source.cardEvidence)].filter((id): id is string => Boolean(id));
    const next = appendUniqueIds(previous, ids);
    ensure(next.length <= limits.card, cardPhotoLimitMessage(limits.card));
    patch.evidence = next[0] ?? source.evidence;
    patch.cardEvidence = next.slice(1);
  }
  if (Array.isArray(data.transfer_evidence) && data.transfer_evidence.length) {
    assertField('transfer');
    const ids: string[] = [];
    for (const photo of data.transfer_evidence) ids.push(await validatePhoto(db, user, photo, item.branch));
    const previous = parseTransferReviews(source.transferReviews, source.transferEvidence);
    const nextIds = appendUniqueIds(previous.map((row) => row.evidenceId), ids);
    ensure(nextIds.length <= limits.transfer, transferPhotoLimitMessage(limits.transfer));
    patch.transferEvidence = nextIds;
    patch.transferReviews = [
      ...previous,
      ...ids.filter((id) => !previous.some((row) => row.evidenceId === id)).map((evidenceId) => ({ evidenceId, status: 'Pendiente' })),
    ] as unknown as Prisma.InputJsonValue;
  }
  const addedPos = [
    ...(Array.isArray(data.pos_evidence_extra) ? data.pos_evidence_extra : []),
    ...(typeof data.pos_evidence === 'string' && data.pos_evidence ? [data.pos_evidence] : []),
  ].filter((id): id is string => typeof id === 'string' && Boolean(id));
  if (addedPos.length) {
    assertField('pos_evidence');
    const ids: string[] = [];
    for (const photo of addedPos) ids.push(await validatePhoto(db, user, photo, item.branch));
    const next = appendUniqueIds(parsePosEvidenceIds(source.posEvidence), ids);
    patch.posEvidence = next.length <= 1 ? (next[0] ?? null) : JSON.stringify(next);
  }
  if (data.sales_evidence && requested.includes('sales_evidence')) {
    patch.salesEvidence = await validateEvidence(db, user, data.sales_evidence, item.branch, false);
  }
  const expensesRequested = correctionIncludes(requested, 'expenses');
  if (expensesRequested && !segment) {
    assertField('expenses');
    const linked = await db.expense.findMany({ where: { cashId } });
    const previousIds = asStringArray(item.expenseIds);
    const previousLinkedSum = linked
      .filter((row) => previousIds.includes(row.id))
      .reduce((sum, row) => sum + Number(row.amountCents), 0);
    const linkedSum = linked.reduce((sum, row) => sum + Number(row.amountCents), 0);
    const historicalExtra = Math.max(0, Number(item.expensesAmount) - previousLinkedSum);
    expenses = linkedSum + historicalExtra;
    patch.expensesAmount = BigInt(expenses);
    patch.expenseIds = [...new Set([...previousIds, ...linked.map((row) => row.id)])];
  }
  if (expensesRequested && segment) assertField('expenses');
  const declared = computeDeclared(cash, card, transfer, expenses, segment ? 0 : Number(item.opening));
  patch.declared = BigInt(declared);
  if (sales != null) patch.difference = BigInt(declared - sales);
  const origin = mine[0]?.origin === 'treasury' ? 'treasury' : 'admin';
  const remaining = open.filter((row) => !mine.some((mineRow) => mineRow.id === row.id));
  const nextStatus = remaining.length ? CASH_CORRECTIONS_PENDING : CASH_RESUBMITTED;
  let saved;
  let segments: CashSegment[] = [];
  if (segment) {
    await db.cashSegment.update({ where: { id: segment.id }, data: patch });
    if (expensesRequested) await syncDayExpenses(db, cashId, segment.id);
    await updateCashVersioned(db, cashId, item.version, { status: nextStatus, reviewReturnTo: origin });
    ({ day: saved, segments } = await recalcDay(db, cashId));
  } else {
    saved = await updateCashVersioned(db, cashId, readVersion(data) ?? item.version, {
      ...(patch as Prisma.CashClosingUncheckedUpdateManyInput),
      ...(sales != null ? { calculatedDifference: BigInt(declared - sales) } : {}),
      status: nextStatus,
      reviewReturnTo: origin,
    });
  }
  const at = nowIso();
  for (const row of mine) {
    await db.correctionRequest.update({
      where: { id: row.id },
      data: { status: 'Respondida', respondedAt: at, responseComment: comment, readAt: row.readAt ?? at },
    });
  }
  const serialized = serializeCash(saved, { segments });
  await writeAudit(db, user, 'cash.correction.responded', {
    ...serialized,
    notify_user_ids: [...new Set(mine.map((row) => row.requesterId))],
  }, serializeCash(item), {
    reason: comment,
    previousStatus: item.status,
    newStatus: nextStatus,
    ...(segment ? { field: `arqueo ${segment.sequence}` } : {}),
  });
  return serialized;
}

export async function adminCorrectCash(db: DbClient, user: AuthUser, cashId: string, data: Record<string, unknown>) {
  if (user.role === 'tesoreria') requirePermission(user, 'edit_treasury_values');
  else requirePermission(user, user.role === 'superadmin' ? 'edit_system_values' : 'edit_cashier_report');
  const item = await getCashRecord(db, user, cashId);
  await lockBranchDay(db, item.branch, item.date);
  const reason = text(data.reason, 'Motivo de la corrección');
  ensure(data.confirm === true, 'Confirma la corrección directa.');
  const changes = Array.isArray(data.changes) ? data.changes : [];
  ensure(changes.length > 0, 'Indica al menos un campo a corregir.');
  const requested = changes.flatMap((change) => change && typeof change === 'object' ? [String((change as Record<string, unknown>).field ?? '')] : []);
  cashEditGate({
    role: user.role,
    status: item.status,
    fields: requested,
    inAdminQueue: inAdminQueue(item),
    inTreasuryQueue: inTreasuryQueue(item),
  });
  const moneyFields = requested.filter((field) => field !== 'date');
  const segment = item.closingKind === 'day' && moneyFields.length ? await findActiveSegment(db, cashId, data.segment_id) : null;
  if (segment) assertCashVersion(item.version, data);
  const target = segment ?? item;
  const allowed = user.role === 'superadmin'
    ? ['cash', 'card', 'transfer', 'denominations', 'notes', 'sales', 'date']
    : ['cash', 'card', 'transfer', 'denominations', 'notes', 'sales'];
  const snapshot = segment
    ? recordView({ ...segment, salesCategories: item.salesCategories, discountCents: item.discountCents })
    : item.originalSnapshot && typeof item.originalSnapshot === 'object'
      ? item.originalSnapshot as Record<string, unknown>
      : recordView(item);
  let cash = Number(target.cashAmount);
  let card = Number(target.card);
  let transfer = Number(target.transfer);
  let sales = target.sales == null ? null : Number(target.sales);
  const expenses = Number(target.expensesAmount);
  const patch: Prisma.CashSegmentUncheckedUpdateInput = {};
  const dayPatch: Prisma.CashClosingUncheckedUpdateManyInput = {};
  const stored = [];
  for (const change of changes) {
    if (!change || typeof change !== 'object') continue;
    const row = change as Record<string, unknown>;
    const field = String(row.field ?? '');
    ensure(allowed.includes(field), `Campo no corregible: ${field}`);
    const previous = field === 'cash' ? String(cash)
      : field === 'card' ? String(card)
      : field === 'transfer' ? String(transfer)
      : field === 'sales' ? String(sales ?? '')
      : JSON.stringify((field === 'date' ? item.date : target[field as 'notes' | 'denominations']) ?? '');
    let next = row.value;
    if (field === 'cash' || field === 'card' || field === 'transfer' || field === 'sales') next = money(row.value);
    if (field === 'denominations') {
      const denominations = parseDenominations(row.value);
      next = denominations;
      cash = denominationTotalCents(denominations ?? {});
      patch.denominations = jsonOrNull(denominations);
      patch.cashAmount = BigInt(cash);
    }
    if (field === 'cash') {
      cash = Number(next);
      patch.cashAmount = BigInt(cash);
    }
    if (field === 'card') {
      card = Number(next);
      patch.card = BigInt(card);
    }
    if (field === 'transfer') {
      transfer = Number(next);
      patch.transfer = BigInt(transfer);
    }
    if (field === 'sales') {
      ensure(user.role === 'superadmin' || target.sales != null, 'La venta se carga en la revisión del administrador.', 409, 'CONFLICT');
      sales = Number(next);
      patch.sales = BigInt(sales);
    }
    if (field === 'notes') {
      patch.notes = String(next ?? '').slice(0, 1000);
    }
    if (field === 'date') {
      const nextDate = validDate(row.value);
      ensure(nextDate !== item.date, 'La fecha es la misma del cuadre.');
      await lockBranchDay(db, item.branch, item.date);
      await lockBranchDay(db, item.branch, nextDate);
      const sameDay = await db.cashClosing.findMany({
        where: { branch: item.branch, date: nextDate, cashier: item.cashier },
        select: { id: true, shift: true, status: true },
      });
      const occupied = sameDay.filter((row) => row.id !== item.id && row.status !== CASH_DRAFT).map((row) => row.shift);
      const shiftBlock = cashShiftConflict(occupied, item.shift);
      ensure(!shiftBlock, shiftBlock ?? 'Esa fecha ya tiene un cuadre de este cajero.', 409, 'CONFLICT');
      next = nextDate;
      dayPatch.date = nextDate;
    }
    const original = snapshot[field] ?? previous;
    stored.push({
      id: hexId(),
      cashId,
      cashVersion: item.version,
      field,
      originalValue: JSON.stringify(original),
      correctedValue: JSON.stringify(next),
      actorId: user.id,
      actorRole: user.role,
      at: nowIso(),
      reason,
      segmentId: segment?.id ?? null,
    });
  }
  const declared = computeDeclared(cash, card, transfer, expenses, segment ? 0 : Number(item.opening));
  const moneyTouched = shouldRecalculateCashDifference(requested);
  if (moneyFields.length) patch.declared = BigInt(declared);
  if (sales != null && moneyTouched) patch.difference = BigInt(declared - sales);
  const valueCorrections = stored.filter((row) => row.field !== 'date').length;
  if (valueCorrections > 0) {
    dayPatch.adminCorrectionCount = { increment: valueCorrections };
  }
  if (typeof dayPatch.date === 'string') {
    await db.expense.updateMany({ where: { cashId }, data: { date: dayPatch.date } });
  }
  let saved;
  let segments: CashSegment[] = [];
  if (segment) {
    await db.cashSegment.update({ where: { id: segment.id }, data: patch });
    await updateCashVersioned(db, cashId, item.version, dayPatch);
    ({ day: saved, segments } = await recalcDay(db, cashId));
  } else {
    saved = await updateCashVersioned(db, cashId, readVersion(data) ?? item.version, {
      ...(patch as Prisma.CashClosingUncheckedUpdateManyInput),
      ...(sales != null && moneyTouched ? { calculatedDifference: BigInt(declared - sales) } : {}),
      ...dayPatch,
    });
  }
  await db.cashFieldCorrection.createMany({ data: stored });
  const serialized = serializeCash(saved, { fieldCorrections: stored as never, segments });
  await writeAudit(db, user, 'cash.admin_corrected', serialized, serializeCash(item), {
    reason,
    previousStatus: item.status,
    newStatus: saved.status,
  });
  return serialized;
}

export async function reviewTransfer(db: DbClient, user: AuthUser, cashId: string, evidenceId: string, data: Record<string, unknown>) {
  requirePermission(user, 'confirm_transfer_evidence');
  const item = await getCashRecord(db, user, cashId);
  await lockBranchDay(db, item.branch, item.date);
  ensure(inTreasuryQueue(item) || item.status === CASH_REVIEWED || user.role === 'superadmin', 'La revisión de transferencias corresponde a Tesorería.', 409, 'CONFLICT');
  ensureMoneyEditable(item.status);
  if (item.closingKind === 'day') return reviewDayTransfer(db, user, item, evidenceId, data);
  const result = applyTransferReview(parseTransferReviews(item.transferReviews, item.transferEvidence), evidenceId, data, user.id, nowIso());
  const declared = Math.max(0, Number(item.declared) + result.transferDelta);
  const saved = await updateCashVersioned(db, cashId, readVersion(data) ?? item.version, {
    transferReviews: result.reviews as unknown as Prisma.InputJsonValue,
    ...(result.transferDelta !== 0 ? {
      transfer: BigInt(Math.max(0, Number(item.transfer) + result.transferDelta)),
      declared: BigInt(declared),
      ...(item.sales != null ? {
        difference: BigInt(declared - Number(item.sales)),
        calculatedDifference: BigInt(declared - Number(item.sales)),
      } : {}),
    } : {}),
  });
  return auditTransferReview(db, user, item, serializeCash(saved), result);
}

/** En un cierre por día el comprobante vive en su arqueo; el día se recalcula después. */
async function reviewDayTransfer(db: DbClient, user: AuthUser, item: CashClosing, evidenceId: string, data: Record<string, unknown>) {
  assertCashVersion(item.version, data);
  const segments = await activeSegments(db, item.id);
  const owner = segmentOwningTransfer(segments, evidenceId, asStringArray(item.transferEvidence));
  ensure(owner, 'Comprobante no encontrado.', 404);
  const result = applyTransferReview(parseTransferReviews(owner.transferReviews, owner.transferEvidence), evidenceId, data, user.id, nowIso());
  await db.cashSegment.update({
    where: { id: owner.id },
    data: {
      transferReviews: result.reviews as unknown as Prisma.InputJsonValue,
      ...(result.transferDelta !== 0 ? segmentMoneyPatch(owner, { transfer: Number(owner.transfer) + result.transferDelta }) : {}),
    },
  });
  const { day, segments: fresh } = await recalcDay(db, item.id);
  return auditTransferReview(db, user, item, serializeCash(day, { segments: fresh }), result);
}

async function auditTransferReview(db: DbClient, user: AuthUser, item: CashClosing, serialized: SerializedCash, result: AppliedTransferReview) {
  const clarification = result.status === 'Requiere aclaración';
  await writeAudit(db, user, clarification ? 'cash.transfer.clarification' : 'cash.transfer.review', {
    ...serialized,
    notify_user_ids: clarification ? [item.cashier] : undefined,
  }, serializeCash(item), {
    field: 'transfer_reviews',
    previousValue: result.previousStatus,
    newValue: result.status,
    reason: result.comment || 'Transferencia revisada',
  });
  return serialized;
}

export async function confirmPendingTransferReviews(db: DbClient, user: AuthUser, cashId: string, data: Record<string, unknown>) {
  requirePermission(user, 'confirm_transfer_evidence');
  const item = await getCashRecord(db, user, cashId);
  ensure(inTreasuryQueue(item) || item.status === CASH_REVIEWED || user.role === 'superadmin', 'La revisión de transferencias corresponde a Tesorería.', 409, 'CONFLICT');
  ensureMoneyEditable(item.status);
  const expected = Number(data.expected);
  ensure(Number.isInteger(expected) && expected >= 1, 'Indica cuántas transferencias vas a confirmar.', 400, 'BAD_REQUEST');
  let serialized: SerializedCash;
  let confirmed: ReturnType<typeof confirmPendingTransfers>['confirmed'];
  if (item.closingKind === 'day') {
    assertCashVersion(item.version, data);
    const segments = await activeSegments(db, cashId);
    const result = confirmPendingTransfers(dayTransferReviews(segments), expected, user.id, nowIso());
    const byId = new Map(result.reviews.map((row) => [row.evidenceId, row]));
    const changed = new Set(result.confirmed.map((row) => row.evidenceId));
    for (const segment of segments) {
      const own = parseTransferReviews(segment.transferReviews, segment.transferEvidence);
      if (!own.some((row) => changed.has(row.evidenceId))) continue;
      await db.cashSegment.update({
        where: { id: segment.id },
        data: { transferReviews: own.map((row) => byId.get(row.evidenceId) ?? row) as unknown as Prisma.InputJsonValue },
      });
    }
    const { day, segments: fresh } = await recalcDay(db, cashId);
    serialized = serializeCash(day, { segments: fresh });
    confirmed = result.confirmed;
  } else {
    const result = confirmPendingTransfers(parseTransferReviews(item.transferReviews, item.transferEvidence), expected, user.id, nowIso());
    const saved = await updateCashVersioned(db, cashId, readVersion(data) ?? item.version, {
      transferReviews: result.reviews as unknown as Prisma.InputJsonValue,
    });
    serialized = serializeCash(saved);
    confirmed = result.confirmed;
  }
  await writeAudit(db, user, 'cash.transfer.review_batch', {
    id: cashId,
    confirmed,
  }, null, {
    reason: `${confirmed.length} transferencias confirmadas en banco`,
    previousStatus: item.status,
    newStatus: serialized.status,
  });
  return { ...serialized, confirmed: confirmed.length };
}

function canManageCorrection(user: AuthUser, row: { requesterId: string }): boolean {
  return user.id === row.requesterId || user.role === 'superadmin';
}

export async function remindCorrection(db: DbClient, user: AuthUser, cashId: string, requestId: string) {
  const item = await getCashRecord(db, user, cashId);
  const row = await db.correctionRequest.findUnique({ where: { id: requestId } });
  ensure(row && row.cashId === cashId, 'Solicitud no encontrada.', 404);
  ensure(canManageCorrection(user, row), 'Solo quien pidió la corrección puede recordar.', 403, 'FORBIDDEN');
  ensure(!['Resuelta', 'Cancelada', 'Respondida'].includes(row.status), 'Esta solicitud ya no está esperando respuesta.', 409, 'CONFLICT');
  const serialized = serializeCash(item);
  const action = row.assigneeType === 'admin' ? 'cash.correction.admin' : 'cash.correction.cashier';
  await writeAudit(db, user, action, {
    ...serialized,
    notify_user_ids: [row.assigneeId],
    correction_id: row.id,
  }, serialized, {
    reason: 'Recordatorio de corrección pendiente.',
    field: Array.isArray(row.fields) ? (row.fields as string[]).join(',') : null,
  });
  return serializeCorrection(row);
}

export async function resolveCorrection(db: DbClient, user: AuthUser, cashId: string, requestId: string) {
  const item = await getCashRecord(db, user, cashId);
  const row = await db.correctionRequest.findUnique({ where: { id: requestId } });
  ensure(row && row.cashId === cashId, 'Solicitud no encontrada.', 404);
  ensure(canManageCorrection(user, row), 'Solo quien pidió la corrección puede marcarla resuelta.', 403, 'FORBIDDEN');
  ensure(row.status !== 'Resuelta' && row.status !== 'Cancelada', 'Esta solicitud ya está resuelta.', 409, 'CONFLICT');
  const updated = await db.correctionRequest.update({
    where: { id: requestId },
    data: { status: 'Resuelta', resolvedAt: nowIso() },
  });
  let saved = item;
  if (item.status === CASH_CASHIER_CORRECTION || item.status === CASH_ADMIN_CORRECTION || item.status === CASH_CORRECTIONS_PENDING) {
    const remaining = await db.correctionRequest.findMany({ where: { cashId, status: { in: [...CORRECTION_OPEN] } } });
    const origin = (item.reviewReturnTo ?? row.origin) === 'treasury' ? 'treasury' : 'admin';
    const next = statusAfterCorrectionRequests(remaining.map((request) => request.assigneeType as CorrectionOwner), origin);
    if (next !== item.status) saved = await updateCashVersioned(db, cashId, item.version, { status: next, reviewReturnTo: origin });
  }
  const serialized = serializeCash(saved);
  await writeAudit(db, user, 'cash.correction.resolved', {
    ...serialized,
    notify_user_ids: [row.assigneeId, row.requesterId],
    correction_id: row.id,
  }, serializeCash(item), {
    reason: row.responseComment || 'Solicitud marcada como resuelta.',
    previousStatus: row.status,
    newStatus: 'Resuelta',
  });
  return serializeCorrection(updated);
}

export async function listCashAudit(db: DbClient, user: AuthUser, cashId: string) {
  requirePermission(user, 'view_audit_history');
  await getCashRecord(db, user, cashId);
  const rows = await db.auditLog.findMany({
    where: { recordId: cashId },
    orderBy: { id: 'desc' },
    take: 200,
  });
  return rows.map((row) => ({
    id: Number(row.id),
    actor: row.actor,
    actor_role: row.actorRole,
    action: row.action,
    record_id: row.recordId,
    at: row.at,
    before_json: row.beforeJson,
    after_json: row.afterJson,
    field: row.field,
    previous_value: row.previousValue,
    new_value: row.newValue,
    reason: row.reason,
    previous_status: row.previousStatus,
    new_status: row.newStatus,
  }));
}

export { inCashierCorrection, getCashDetail };
