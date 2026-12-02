import { Prisma } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import { requireBranch } from '../../shared/access.js';
import { hexId } from '../../shared/dates.js';
import { ensure } from '../../shared/errors.js';
import { computeDeclared, denominationTotalCents, money, parseDecimal } from '../../shared/money.js';
import { requirePermission } from '../../shared/permissions.js';
import { asStringArray } from '../../shared/serialize.js';
import { isDraft } from '../../shared/cash-status.js';
import { ALL_DAY_SHIFT, DEFAULT_CASH_PHOTO_LIMITS, DENOMINATIONS, EXPENSE_SHIFTS, SHIFTS, type AuthUser } from '../../shared/types.js';
import { cashEvidenceIds } from '../evidence/evidence.access.js';
import { validateEvidence, validatePhoto } from '../evidence/evidence.service.js';
import { findUserById } from '../users/user.repository.js';

export function canClaimCashDraft(
  draft: { status: string; createdBy: string | null; cashier: string },
  userId: string,
  role?: string,
): boolean {
  if (!isDraft(draft.status)) return false;
  if (role === 'superadmin') return true;
  return draft.createdBy === userId || draft.cashier === userId;
}

/** Un id que ya no existe no debe crear otro borrador. */
export function draftUpsertMode(requestedId: string | null, found: boolean): 'update' | 'create' | 'missing' {
  if (requestedId) return found ? 'update' : 'missing';
  return found ? 'update' : 'create';
}

/** Conserva autor/rol/motivo del borrador al enviarlo (p. ej. admin → cajero). */
export function submitProvenanceFromDraft(
  draft: { createdBy: string | null; createdByRole: string | null; creationReason: string | null } | null | undefined,
  userId: string,
  resolved: { createdByRole: string; creationReason: string | null },
) {
  return {
    createdBy: draft?.createdBy ?? userId,
    createdByRole: draft?.createdByRole ?? resolved.createdByRole,
    creationReason: draft?.creationReason ?? resolved.creationReason,
  };
}

export function asShift(value: unknown): (typeof SHIFTS)[number] {
  ensure(typeof value === 'string' && SHIFTS.includes(value as (typeof SHIFTS)[number]), 'Jornada inválida.');
  return value as (typeof SHIFTS)[number];
}

export function asExpenseShift(value: unknown): (typeof EXPENSE_SHIFTS)[number] {
  // La jornada ya no se elige: si no viene una válida, se usa un valor interno por defecto.
  return typeof value === 'string' && EXPENSE_SHIFTS.includes(value as (typeof EXPENSE_SHIFTS)[number])
    ? (value as (typeof EXPENSE_SHIFTS)[number])
    : 'Mañana';
}

export function collectCardPhotos(data: Record<string, unknown>): unknown[] {
  if (Array.isArray(data.evidence)) return data.evidence;
  const extra = Array.isArray(data.card_evidence) ? data.card_evidence : [];
  const first = typeof data.evidence === 'string' && data.evidence ? [data.evidence] : [];
  return [...first, ...extra];
}

export function parseDenominations(value: unknown, required = true): Record<string, number> | null {
  if (value == null) {
    ensure(!required, 'Registra el conteo de efectivo.');
    return null;
  }
  ensure(typeof value === 'object' && !Array.isArray(value) && Object.keys(value as object).length > 0, 'Registra el conteo de efectivo.');
  const entries = Object.entries(value as Record<string, unknown>);
  ensure(entries.every(([key]) => (DENOMINATIONS as readonly string[]).includes(key)), 'Denominación inválida.');
  const parsed = Object.fromEntries(
    entries.map(([key, count]) => [key, parseDecimal(count, 'Cantidad de billetes o monedas', 0).toNumber()]),
  );
  ensure(Object.values(parsed).every((count) => count <= 100000), 'Cantidad fuera de rango.');
  return parsed;
}

export function canAssignAsCashResponsible(
  actor: Pick<AuthUser, 'id'>,
  assignee: Pick<AuthUser, 'id' | 'role' | 'active' | 'branches'>,
  branch: string,
): boolean {
  if (!assignee.active) return false;
  if (assignee.id === actor.id) return true;
  return assignee.role === 'cajero' && assignee.branches.includes(branch);
}

export async function resolveCashier(db: DbClient, user: AuthUser, data: Record<string, unknown>, branch: string) {
  if (user.role === 'cajero') {
    return { cashierId: user.id, createdByRole: 'cajero' as const, creationReason: null as string | null };
  }
  requirePermission(user, 'create_reconciliation_as_admin');
  requireBranch(user, branch);
  const cashierId = String(data.cashier ?? '');
  const cashier = await findUserById(db, cashierId);
  ensure(cashier, 'Selecciona un cajero activo o asígnate como responsable.');
  ensure(canAssignAsCashResponsible(user, cashier, branch), 'Selecciona un cajero activo o asígnate como responsable.');
  const reason = typeof data.creation_reason === 'string' ? data.creation_reason.trim().slice(0, 1000) : '';
  return {
    cashierId: cashier.id,
    createdByRole: user.role,
    creationReason: reason || null,
  };
}

export async function loadPendingExpenses(
  db: DbClient,
  user: AuthUser,
  cashierId: string,
  branch: string,
  day: string,
  /** null: el cierre de un día con arqueos toma los gastos libres de cualquier jornada. */
  shift: string | null,
) {
  requireBranch(user, branch);
  if (user.role === 'cajero') ensure(cashierId === user.id, 'Solo puedes tomar tus gastos.', 403, 'FORBIDDEN');
  const shiftFilter = shift == null
    ? {}
    : shift === ALL_DAY_SHIFT
      ? { shift: { in: ['Mañana', 'Noche', ALL_DAY_SHIFT] } }
      : { shift };
  return db.expense.findMany({
    where: {
      ...(user.role === 'superadmin' ? {} : { cashier: cashierId }),
      branch,
      date: day,
      cashId: null,
      ...shiftFilter,
    },
    orderBy: { createdAt: 'asc' },
  });
}

export function linkedEvidenceIds(row: Parameters<typeof cashEvidenceIds>[0] | null | undefined): Set<string> {
  return new Set(row ? cashEvidenceIds(row) : []);
}

export async function readPhotoIds(
  db: DbClient,
  user: AuthUser,
  photos: unknown[],
  branch: string,
  allowedIds?: ReadonlySet<string>,
): Promise<string[]> {
  const ids: string[] = [];
  for (const photo of photos) ids.push(await validatePhoto(db, user, photo, branch, allowedIds));
  return ids;
}

export function uniqueEvidenceIds(value: unknown, max: number, message: string): string[] {
  const raw = Array.isArray(value) ? value : [];
  const ids = [...new Set(raw.filter((id): id is string => typeof id === 'string' && Boolean(id)))];
  ensure(ids.length <= max, message);
  return ids;
}

export async function readNotesEvidenceIds(
  db: DbClient,
  user: AuthUser,
  data: Record<string, unknown>,
  branch: string,
  allowedIds?: ReadonlySet<string>,
  max: number = DEFAULT_CASH_PHOTO_LIMITS.notes,
): Promise<string[]> {
  const ids = uniqueEvidenceIds(data.notes_evidence, max, notesEvidenceLimitMessage(max));
  const out: string[] = [];
  for (const id of ids) {
    const validated = await validateEvidence(db, user, id, branch, false, allowedIds);
    if (validated) out.push(validated);
  }
  return out;
}

export function transferPhotoLimitMessage(max: number = DEFAULT_CASH_PHOTO_LIMITS.transfer): string {
  return `Máximo ${max} fotos de transferencias.`;
}

export function notesEvidenceLimitMessage(max: number = DEFAULT_CASH_PHOTO_LIMITS.notes): string {
  return `Máximo ${max} soportes de notas.`;
}

export function cardPhotoLimitMessage(max: number = DEFAULT_CASH_PHOTO_LIMITS.card): string {
  return max === 1 ? 'Sube 1 foto del cierre de datáfono.' : `Sube entre 1 y ${max} fotos del cierre de datáfono.`;
}

export function originalSnapshot(values: {
  cash: number;
  card: number;
  transfer: number;
  expenses: number;
  declared: number;
  denominations: Record<string, number> | null;
  notes: string;
  evidence: string | null;
  cardEvidence: string[];
  posEvidence: string | null;
  transferEvidence: string[];
  notesEvidence?: string[];
}) {
  return {
    cash: values.cash,
    card: values.card,
    transfer: values.transfer,
    expenses: values.expenses,
    declared: values.declared,
    denominations: values.denominations,
    notes: values.notes,
    notes_evidence: values.notesEvidence ?? [],
    evidence: values.evidence,
    card_evidence: values.cardEvidence,
    pos_evidence: values.posEvidence,
    transfer_evidence: values.transferEvidence,
  };
}

export function jsonOrNull(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  return value == null ? Prisma.JsonNull : value as Prisma.InputJsonValue;
}

export function declaredFrom(cash: number, card: number, transfer: number, expenses: number, opening = 0): number {
  return computeDeclared(cash, card, transfer, expenses, opening);
}

export function moneyOrZero(value: unknown): number {
  if (value == null || value === '') return 0;
  return money(value);
}

export { asStringArray, denominationTotalCents, hexId, money };
