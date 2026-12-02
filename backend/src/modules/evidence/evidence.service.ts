import { createHash } from 'node:crypto';
import type { DbClient } from '../../config/database.js';
import { requireBranch, requireRole } from '../../shared/access.js';
import { hexId } from '../../shared/dates.js';
import { AppError, ensure } from '../../shared/errors.js';
import { CASH_DRAFT, LOSS_READ, type AuthUser } from '../../shared/types.js';
import { getCashRecord } from '../cuadres/cuadre.repository.js';
import { cashEvidenceIds } from './evidence.access.js';
import { readCashGrant, writeCashGrant } from './evidence-grant.js';
import { evidenceStore } from './evidence.store.js';
import { makeThumbnail } from './thumbnail.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PDF = Buffer.from('%PDF');

function looksLike(buffer: Buffer, prefix: Buffer): boolean {
  return buffer.subarray(0, prefix.length).equals(prefix);
}

export async function uploadEvidence(db: DbClient, user: AuthUser, data: {
  branch?: unknown;
  mime?: unknown;
  data?: unknown;
  thumb_mime?: unknown;
  thumb_data?: unknown;
  sha256?: unknown;
  width?: unknown;
  height?: unknown;
}) {
  requireRole(user, ['cajero', 'administrador', 'jefe', 'ingeniera', 'tesoreria']);
  requireBranch(user, data.branch);
  let raw: Buffer;
  try {
    raw = Buffer.from(String(data.data ?? ''), 'base64');
  } catch {
    throw new AppError('Archivo inválido.');
  }
  ensure(raw.length > 0 && raw.length <= 8 * 1024 * 1024, 'La evidencia debe pesar máximo 8 MB.');
  const mime = data.mime;
  ensure(
    (mime === 'image/jpeg' && looksLike(raw, JPEG)) ||
      (mime === 'image/png' && looksLike(raw, PNG)) ||
      (mime === 'application/pdf' && looksLike(raw, PDF)),
    'Usa una imagen PNG/JPG o un PDF válido.',
  );
  const sha256 = createHash('sha256').update(raw).digest('hex');
  const existing = await db.evidence.findFirst({
    where: { owner: user.id, branch: String(data.branch), sha256, variant: 'full' },
  });
  if (existing) return { id: existing.id, duplicate: true };
  const id = hexId();
  await evidenceStore.write(id, raw);
  await db.evidence.create({
    data: {
      id,
      owner: user.id,
      branch: String(data.branch),
      mime: String(mime),
      variant: 'full',
      width: typeof data.width === 'number' ? data.width : null,
      height: typeof data.height === 'number' ? data.height : null,
      byteSize: raw.length,
      sha256,
    },
  });
  if (typeof data.thumb_data === 'string' && data.thumb_data && (data.thumb_mime === 'image/jpeg' || data.thumb_mime === 'image/png')) {
    try {
      const thumb = Buffer.from(data.thumb_data, 'base64');
      if (thumb.length > 0 && thumb.length <= 2 * 1024 * 1024) {
        const thumbId = hexId();
        await evidenceStore.write(thumbId, thumb);
        await db.evidence.create({
          data: {
            id: thumbId,
            owner: user.id,
            branch: String(data.branch),
            mime: String(data.thumb_mime),
            variant: 'thumb',
            parentId: id,
            byteSize: thumb.length,
          },
        });
      }
    } catch {
      /* la miniatura es opcional */
    }
  }
  return { id, duplicate: false };
}

export async function validateEvidence(
  db: DbClient,
  user: AuthUser,
  key: unknown,
  branch: string,
  required = true,
  allowedIds?: ReadonlySet<string>,
): Promise<string | null> {
  if (!key && !required) return null;
  const row = await db.evidence.findUnique({ where: { id: String(key ?? '') } });
  const linkedToDraft = Boolean(row && allowedIds?.has(row.id));
  ensure(
    row != null && row.branch === branch && (row.owner === user.id || linkedToDraft),
    'Adjunta una evidencia propia de esta sede.',
  );
  return row.id;
}

export async function validatePhoto(
  db: DbClient,
  user: AuthUser,
  key: unknown,
  branch: string,
  allowedIds?: ReadonlySet<string>,
): Promise<string> {
  const id = await validateEvidence(db, user, key, branch, true, allowedIds);
  ensure(id, 'Adjunta una evidencia propia de esta sede.');
  const row = await db.evidence.findUnique({ where: { id } });
  ensure(row?.mime === 'image/png' || row?.mime === 'image/jpeg', 'La evidencia debe ser una foto JPG o PNG.');
  return id;
}

function cashEvidenceWhere(accessId: string) {
  return {
    OR: [
      { evidence: accessId },
      { salesEvidence: accessId },
      { discountEvidence: accessId },
      { posEvidence: accessId },
      { posEvidence: { contains: accessId } },
      { cardEvidence: { array_contains: accessId } },
      { transferEvidence: { array_contains: accessId } },
    ],
  };
}

async function evidenceLinkedToCash(db: DbClient, user: AuthUser, accessId: string): Promise<boolean> {
  const row = await db.cashClosing.findFirst({
    where: {
      branch: { in: user.branches },
      ...(user.role === 'cajero' ? { cashier: user.id } : {}),
      AND: [
        user.role === 'superadmin'
          ? {}
          : {
              OR: [
                { status: { not: CASH_DRAFT } },
                { createdBy: user.id },
                { cashier: user.id },
              ],
            },
        cashEvidenceWhere(accessId),
      ],
    },
    select: { id: true },
  });
  return Boolean(row);
}

async function evidenceLinkedToExpense(db: DbClient, user: AuthUser, accessId: string): Promise<boolean> {
  const row = await db.expense.findFirst({
    where: {
      evidence: accessId,
      branch: { in: user.branches },
      ...(user.role === 'cajero' ? { cashier: user.id } : {}),
    },
    select: { id: true },
  });
  return Boolean(row);
}

async function evidenceLinkedToLoss(db: DbClient, user: AuthUser, accessId: string): Promise<boolean> {
  const row = await db.loss.findFirst({
    where: {
      branch: { in: user.branches },
      OR: [{ evidence: accessId }, { authorizationEvidence: accessId }],
    },
    select: { id: true },
  });
  return Boolean(row);
}

async function evidenceLinkedToCorrection(db: DbClient, user: AuthUser, accessId: string): Promise<boolean> {
  const row = await db.correctionRequest.findFirst({
    where: {
      OR: [{ assigneeId: user.id }, { requesterId: user.id }],
      evidence: { array_contains: accessId },
    },
    select: { id: true },
  });
  return Boolean(row);
}

async function ensureThumbnail(db: DbClient, parent: { id: string; owner: string; branch: string; mime: string }, file: Buffer) {
  const thumb = await makeThumbnail(file, parent.mime);
  if (!thumb) return null;
  const thumbId = hexId();
  await evidenceStore.write(thumbId, thumb);
  await db.evidence.create({
    data: {
      id: thumbId,
      owner: parent.owner,
      branch: parent.branch,
      mime: 'image/jpeg',
      variant: 'thumb',
      parentId: parent.id,
      byteSize: thumb.length,
    },
  });
  return thumb;
}

async function allowedByCash(db: DbClient, user: AuthUser, cashId: string, accessId: string): Promise<boolean> {
  const cached = readCashGrant(user.id, cashId, accessId);
  if (cached != null) return cached;
  try {
    const cash = await getCashRecord(db, user, cashId);
    const segments = cash.closingKind === 'day' ? await db.cashSegment.findMany({ where: { cashId: cash.id } }) : [];
    const ids = [...cashEvidenceIds(cash), ...segments.flatMap((segment) => cashEvidenceIds(segment))];
    writeCashGrant(user.id, cash.id, ids);
    return ids.includes(accessId);
  } catch {
    return false;
  }
}

export async function getEvidence(db: DbClient, user: AuthUser, key: string, size?: string, cashId?: string) {
  const parent = await db.evidence.findUnique({ where: { id: key } });
  const thumbRow = size === 'thumb'
    ? await db.evidence.findFirst({ where: { parentId: key, variant: 'thumb' } })
    : null;
  const row = thumbRow ?? parent;
  ensure(row, 'Evidencia no encontrada.', 404);
  const accessId = row.parentId || row.id;
  let allowed = row.owner === user.id && user.branches.includes(row.branch);
  if (!allowed && cashId && user.branches.includes(row.branch)) allowed = await allowedByCash(db, user, cashId, accessId);
  if (!allowed && user.branches.includes(row.branch)) allowed = await evidenceLinkedToCash(db, user, accessId);
  if (!allowed && user.branches.includes(row.branch)) allowed = await evidenceLinkedToExpense(db, user, accessId);
  if (!allowed && user.branches.includes(row.branch) && (user.role === 'superadmin' || LOSS_READ.includes(user.role))) {
    allowed = await evidenceLinkedToLoss(db, user, accessId);
  }
  if (!allowed) allowed = await evidenceLinkedToCorrection(db, user, accessId);
  ensure(allowed, 'No tienes acceso a esta evidencia.', 403, 'FORBIDDEN');
  let file = (await evidenceStore.read(row.id)) ?? (row.data ? Buffer.from(row.data) : null);
  let mime = row.mime;
  if (size === 'thumb' && !thumbRow && parent && file) {
    const generated = await ensureThumbnail(db, parent, file);
    if (generated) {
      file = generated;
      mime = 'image/jpeg';
    }
  }
  ensure(file, 'Evidencia no encontrada.', 404);
  const extension = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg';
  const disposition = `${mime === 'application/pdf' ? 'attachment' : 'inline'}; filename="evidencia.${extension}"`;
  return { data: file, mime, disposition };
}
