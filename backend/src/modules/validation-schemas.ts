import { z } from 'zod';
import { CASH_PHOTO_LIMIT_CEILING, SHIFTS } from '../shared/types.js';

const evidenceId = z.string().max(64);
const branchId = z.string().max(64);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const shift = z.enum(SHIFTS);
const moneyStr = z.union([z.string(), z.number()]);

const cashSharedFields = {
  branch: branchId,
  date: dateStr,
  shift,
  cashier: z.string().max(128).optional(),
  opening: moneyStr.optional(),
  cash: moneyStr.optional(),
  card: moneyStr.optional(),
  transfer: moneyStr.optional(),
  denominations: z.record(z.string(), z.number()).optional(),
  notes: z.string().max(1000).optional(),
  notes_evidence: z.array(evidenceId).max(CASH_PHOTO_LIMIT_CEILING.notes).optional(),
  evidence: evidenceId.nullish(),
  card_evidence: z.array(evidenceId).max(CASH_PHOTO_LIMIT_CEILING.card).optional(),
  transfer_evidence: z.array(evidenceId).max(CASH_PHOTO_LIMIT_CEILING.transfer).optional(),
  transfer_items: z.array(z.object({
    id: z.string().max(64),
    amount: moneyStr,
    label: z.string().max(40).nullish(),
  })).max(CASH_PHOTO_LIMIT_CEILING.transfer).optional(),
  creation_reason: z.string().max(1000).optional(),
  draft_id: z.string().max(64).optional(),
  id: z.string().max(64).optional(),
  tramo: z.enum(['arqueo', 'cierre']).optional(),
  time_label: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  devoluciones: z.array(z.object({
    id: z.string().max(64).optional(),
    amount: moneyStr,
    reason: z.string().max(300).optional(),
  })).max(50).optional(),
  // Gastos que el cajero adjunta a este arqueo (de entre sus pendientes).
  expense_ids: z.array(z.string().max(64)).max(100).optional(),
};

export const cashDraftSchema = z.object({
  ...cashSharedFields,
  pos_evidence: evidenceId.nullish(),
}).strict();

export const cashCreateSchema = z.object({
  ...cashSharedFields,
  pos_evidence: z.string().min(1).max(64),
}).strict();

export const cashReviewSchema = z.object({
  sales: moneyStr.optional(),
  sales_mode: z.string().max(20).optional(),
  categories: z.array(z.record(z.string(), z.unknown())).optional(),
  notes: z.string().max(1000).optional(),
  evidence: evidenceId.nullish(),
  version: z.number().int().min(1),
  override: z.boolean().optional(),
  segment_id: z.string().max(64).optional(),
}).strict();

export const cashConfirmSchema = z.object({
  treasury_sales: z.array(z.record(z.string(), z.unknown())).optional(),
  difference_action: z.enum(['confirm', 'correct']).optional(),
  real_difference: moneyStr.optional(),
  correction_reason: z.string().max(500).optional(),
  transfer_exception_reason: z.string().max(500).optional(),
  notes: z.string().max(1000).optional(),
  evidence: evidenceId.nullish(),
  discount: moneyStr.optional(),
  version: z.number().int().min(1),
}).strict();

export const treasurySalesSchema = z.object({
  treasury_sales: z.array(z.record(z.string(), z.unknown())).optional(),
  version: z.number().int().min(1),
}).strict();

export const correctionsRequestSchema = z.object({
  assignee_type: z.enum(['cashier', 'admin']).optional(),
  reason: z.string().max(100),
  fields: z.array(z.string().max(64)).min(1).max(30),
  explanation: z.string().max(2000),
  due_at: dateStr.optional(),
  evidence: z.array(evidenceId).max(10).optional(),
  version: z.number().int().min(1),
  segment_id: z.string().max(64).optional(),
}).strict();

export const correctionRespondSchema = z.object({
  response_comment: z.string().max(2000),
  denominations: z.record(z.string(), z.number()).optional(),
  cash: moneyStr.optional(),
  card: moneyStr.optional(),
  transfer: moneyStr.optional(),
  notes: z.string().max(1000).optional(),
  notes_evidence: z.array(evidenceId).max(CASH_PHOTO_LIMIT_CEILING.notes).optional(),
  review_notes: z.string().max(1000).optional(),
  sales: moneyStr.optional(),
  sales_evidence: evidenceId.nullish(),
  evidence: evidenceId.nullish(),
  card_evidence: z.array(evidenceId).max(CASH_PHOTO_LIMIT_CEILING.card).optional(),
  transfer_evidence: z.array(evidenceId).max(CASH_PHOTO_LIMIT_CEILING.transfer).optional(),
  pos_evidence: evidenceId.nullish(),
  pos_evidence_extra: z.array(evidenceId).max(10).optional(),
  version: z.number().int().min(1),
  segment_id: z.string().max(64).optional(),
}).strict();

export const adminCorrectSchema = z.object({
  fields: z.record(z.string(), z.unknown()).optional(),
  notes: z.string().max(1000).optional(),
  reason: z.string().max(1000).optional(),
  confirm: z.boolean().optional(),
  changes: z.array(z.object({
    field: z.string().max(40),
    value: z.unknown(),
  })).max(20).optional(),
  version: z.number().int().min(1),
  segment_id: z.string().max(64).optional(),
}).strict();

export const confirmPendingTransfersSchema = z.object({
  version: z.number().int().min(1),
  expected: z.number().int().min(1),
}).strict();

export const cashCancelSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  version: z.number().int().optional(),
}).strict();

export const revertConfirmedSchema = z.object({
  reason: z.string().max(500),
  confirm: z.literal(true),
  version: z.number().int().optional(),
}).strict();

export const overrideStatusSchema = z.object({
  status: z.string().max(50),
  reason: z.string().max(500),
  confirm: z.literal(true),
  version: z.number().int().optional(),
}).strict();

export const evidenceUploadSchema = z.object({
  branch: branchId,
  mime: z.enum(['image/jpeg', 'image/png', 'application/pdf']),
  data: z.string().max(12 * 1024 * 1024),
  thumb_mime: z.enum(['image/jpeg', 'image/png']).optional(),
  thumb_data: z.string().max(3 * 1024 * 1024).optional(),
  sha256: z.string().max(64).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
}).strict();

export const lossCreateSchema = z.object({
  branch: branchId,
  date: dateStr,
  product: z.string().max(64).optional(),
  product_name: z.string().max(150).optional(),
  unit: z.enum(['kg', 'unidad']),
  quantity: moneyStr,
  responsibles: z.array(z.string().max(64)).min(1).max(20),
  new_responsibles: z.array(z.string().max(150)).max(5).optional(),
  reason: z.string().max(2000),
  evidence: evidenceId.optional(),
}).strict();

export const lossReviewSchema = z.object({
  status: z.enum(['Aprobada', 'Rechazada']),
  responsibles: z.array(z.string().max(64)).min(1).max(20),
  new_responsibles: z.array(z.string().max(150)).max(5).optional(),
  notes: z.string().max(2000),
}).strict();

export const lossAuthorizeSchema = z.object({
  reference: z.string().max(200),
  evidence: evidenceId.optional(),
}).strict();

export const catalogSaveSchema = z.object({
  id: z.string().max(64).optional(),
  name: z.string().max(150),
  branch: branchId.optional(),
  job: z.string().max(100).optional(),
  zone: z.enum(['Cocina', 'Servicio']).optional(),
  document: z.string().max(20).optional(),
  cc: z.string().max(20).optional(),
  siigo_contract: z.string().max(60).optional(),
  siigoContract: z.string().max(60).optional(),
  active: z.boolean().optional(),
  price_unit: moneyStr.optional(),
  price_kg: moneyStr.optional(),
  role: z.string().max(30).optional(),
  branches: z.array(branchId).optional(),
  email: z.string().email().optional(),
  password: z.string().max(128).optional(),
  uid: z.string().max(128).optional(),
}).passthrough();

export const employeeImportSchema = z.object({
  csv: z.string().max(2 * 1024 * 1024),
}).strict();

export const productImportSchema = z.object({
  csv: z.string().max(2 * 1024 * 1024),
}).strict();

export const cashPhotoLimitsSchema = z.object({
  transfer: z.number().int().min(1).max(CASH_PHOTO_LIMIT_CEILING.transfer),
  card: z.number().int().min(1).max(CASH_PHOTO_LIMIT_CEILING.card),
  notes: z.number().int().min(0).max(CASH_PHOTO_LIMIT_CEILING.notes),
}).strict();
