import type { DbClient } from '../../config/database.js';
import { requireBranch, requireRole } from '../../shared/access.js';
import { dateBounds, hexId, nowIso, text, validDate } from '../../shared/dates.js';
import { ensure } from '../../shared/errors.js';
import { centsFromQuantity, parseDecimal } from '../../shared/money.js';
import type { AuthUser } from '../../shared/types.js';
import { writeAudit } from '../audit/audit.service.js';
import { validateEvidence } from '../evidence/evidence.service.js';
import { getLossRecord, listLosses } from './baja.repository.js';
import { serializeLoss } from './baja.serializer.js';

async function createNamedEmployees(db: DbClient, branch: string, values: unknown): Promise<string[]> {
  if (values == null) return [];
  ensure(Array.isArray(values), 'Responsables nuevos inválidos.');
  const ids: string[] = [];
  for (const value of values) {
    const name = text(value, 'Nombre del responsable', 150);
    const saved = await db.employee.create({
      data: {
        id: hexId(),
        name,
        branch,
        job: 'Sin asignar',
        zone: 'Servicio',
        document: '',
        siigoContract: '',
        active: true,
      },
    });
    ids.push(saved.id);
  }
  return ids;
}

async function responsibleIds(db: DbClient, branch: string, values: unknown, newNames?: unknown): Promise<string[]> {
  const created = await createNamedEmployees(db, branch, newNames);
  const incoming = Array.isArray(values) ? values : [];
  ensure(incoming.every((item) => typeof item === 'string'), 'Responsables inválidos.');
  const ids = [...(incoming as string[]), ...created];
  ensure(ids.length >= 1 && ids.length <= 20, 'Selecciona al menos un responsable (máximo 20).');
  ensure(new Set(ids).size === ids.length, 'Hay responsables repetidos.');
  if (ids.includes('empresa')) {
    ensure(ids.length === 1 && ids[0] === 'empresa', 'Empresa no puede combinarse con empleados.');
  } else {
    const employees = await db.employee.findMany({ where: { id: { in: ids } } });
    const employeeMap = new Map(employees.map((emp) => [emp.id, emp]));
    for (const id of ids) {
      const employee = employeeMap.get(id);
      ensure(employee != null && employee.branch === branch && employee.active, 'El responsable no pertenece a esta sede o está inhabilitado.');
    }
  }
  return ids;
}

async function resolveProduct(db: DbClient, data: Record<string, unknown>) {
  const customName = typeof data.product_name === 'string' ? data.product_name.trim() : '';
  if (customName) {
    const existing = await db.product.findFirst({
      where: { name: { equals: customName, mode: 'insensitive' }, active: true },
    });
    if (existing) return existing;
    return db.product.create({
      data: {
        id: hexId(),
        name: text(customName, 'Producto', 150),
        unit: data.unit === 'kg' ? 'kg' : 'unidad',
        priceCents: 0n,
        priceUnitCents: 0n,
        priceKgCents: 0n,
        active: true,
      },
    });
  }
  const product = await db.product.findUnique({ where: { id: String(data.product ?? '') } });
  ensure(product && product.active, 'Producto inválido o inactivo.');
  return product;
}

export async function createLoss(db: DbClient, user: AuthUser, data: Record<string, unknown>) {
  requireRole(user, ['administrador', 'jefe']);
  requireBranch(user, data.branch);
  const product = await resolveProduct(db, data);
  const unit = data.unit;
  ensure(unit === 'kg' || unit === 'unidad', 'Selecciona si reportas por cantidad o por peso.');
  const price = Number(unit === 'kg' ? product.priceKgCents : product.priceUnitCents) || 0;
  const qty = parseDecimal(data.quantity, 'Cantidad', unit === 'kg' ? 3 : 0, { positive: true });
  const saved = await db.loss.create({
    data: {
      id: hexId(),
      branch: data.branch,
      date: validDate(data.date),
      product: product.id,
      productName: product.name,
      unit,
      quantity: qty.toString(),
      priceCents: BigInt(price),
      totalCents: BigInt(centsFromQuantity(qty, price)),
      responsibles: await responsibleIds(db, data.branch, data.responsibles, data.new_responsibles),
      reason: text(data.reason, 'Descripción'),
      evidence: (await validateEvidence(db, user, data.evidence, data.branch)) ?? '',
      status: 'Pendiente',
      payrollStatus: 'No autorizada',
      createdBy: user.id,
      createdAt: nowIso(),
    },
  });
  const serialized = serializeLoss(saved);
  await writeAudit(db, user, 'loss.create', serialized);
  return serialized;
}

export async function reviewLoss(db: DbClient, user: AuthUser, id: string, data: Record<string, unknown>) {
  requireRole(user, ['ingeniera']);
  const item = await getLossRecord(db, user, id);
  const before = serializeLoss(item);
  ensure(item.status === 'Pendiente', 'Esta baja ya fue revisada.', 409, 'CONFLICT');
  const status = data.status;
  ensure(status === 'Aprobada' || status === 'Rechazada', 'Estado inválido.');
  const responsibles = await responsibleIds(db, item.branch, data.responsibles, data.new_responsibles);
  const total = Number(item.totalCents);
  const allocations =
    status === 'Aprobada'
      ? responsibles.map((employee, index) => ({
          employee,
          cents: Math.floor(total / responsibles.length) + (index < total % responsibles.length ? 1 : 0),
        }))
      : undefined;
  const updated = await db.loss.update({
    where: { id },
    data: {
      responsibles,
      reviewNotes: text(data.notes, 'Motivo de la decisión'),
      status,
      reviewer: user.id,
      reviewedAt: nowIso(),
      ...(allocations ? { allocations } : {}),
      payrollStatus:
        status === 'Aprobada' ? (responsibles[0] === 'empresa' && responsibles.length === 1 ? 'Asume empresa' : 'Pendiente de autorización') : item.payrollStatus,
    },
  });
  const serialized = serializeLoss(updated);
  await writeAudit(db, user, 'loss.review', serialized, before);
  return serialized;
}

export async function authorizePayroll(db: DbClient, user: AuthUser, id: string, data: Record<string, unknown>) {
  requireRole(user, ['ingeniera']);
  const item = await getLossRecord(db, user, id);
  const before = serializeLoss(item);
  ensure(item.status === 'Aprobada' && item.payrollStatus === 'Pendiente de autorización', 'La baja no está pendiente de autorización.', 409, 'CONFLICT');
  const updated = await db.loss.update({
    where: { id },
    data: {
      authorizationReference: text(data.reference, 'Referencia de autorización'),
      authorizationEvidence: await validateEvidence(db, user, data.evidence, item.branch),
      payrollStatus: 'Autorizada para exportar',
      authorizedBy: user.id,
      authorizedAt: nowIso(),
    },
  });
  const serialized = serializeLoss(updated);
  await writeAudit(db, user, 'loss.authorize', serialized, before);
  return serialized;
}

export async function listSerializedLosses(db: DbClient, user: AuthUser) {
  return (await listLosses(db, user)).map(serializeLoss);
}

export function csvSafe(value: unknown): string {
  let textValue = value == null ? '' : String(value);
  if (/^\s*[=+\-@\t\r]/.test(textValue)) textValue = `'${textValue}`;
  if (/[",\n\r]/.test(textValue)) return `"${textValue.replaceAll('"', '""')}"`;
  return textValue;
}

export async function payrollCsv(
  db: DbClient,
  user: AuthUser,
  filters: { branch?: string; from?: string; to?: string },
): Promise<string> {
  const date = dateBounds(filters.from, filters.to);
  const askedBranch = filters.branch?.trim() ?? '';
  if (askedBranch && !user.branches.includes(askedBranch)) {
    return `\uFEFF${'reporte,fecha,sede,empleado_id,empleado,cc,contrato_siigo,valor_COP,autorizacion'}\n`;
  }
  const losses = await db.loss.findMany({
    where: {
      payrollStatus: 'Autorizada para exportar',
      branch: askedBranch ? askedBranch : { in: user.branches },
      ...(date ? { date } : {}),
    },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
  });
  const employeeIds = new Set<string>();
  for (const item of losses) {
    const allocations = Array.isArray(item.allocations) ? item.allocations : [];
    for (const allocation of allocations) {
      if (allocation && typeof allocation === 'object' && typeof (allocation as { employee?: unknown }).employee === 'string') {
        employeeIds.add((allocation as { employee: string }).employee);
      }
    }
  }
  const employees = employeeIds.size
    ? await db.employee.findMany({ where: { id: { in: [...employeeIds] } } })
    : [];
  const byId = new Map(employees.map((employee) => [employee.id, employee]));
  const lines = ['reporte,fecha,sede,empleado_id,empleado,cc,contrato_siigo,valor_COP,autorizacion'];
  for (const item of losses) {
    const allocations = Array.isArray(item.allocations) ? item.allocations : [];
    for (const allocation of allocations) {
      if (!allocation || typeof allocation !== 'object') continue;
      const record = allocation as { employee?: unknown; cents?: unknown };
      if (typeof record.employee !== 'string') continue;
      const employee = byId.get(record.employee);
      const cents = typeof record.cents === 'number' ? record.cents : Number(record.cents);
      lines.push(
        [
          csvSafe(item.id),
          csvSafe(item.date),
          csvSafe(item.branch),
          csvSafe(record.employee),
          csvSafe(employee?.name ?? record.employee),
          csvSafe(employee?.document ?? ''),
          csvSafe(employee?.siigoContract ?? ''),
          csvSafe((cents / 100).toFixed(2)),
          csvSafe(item.authorizationReference),
        ].join(','),
      );
    }
  }
  return `\uFEFF${lines.join('\n')}\n`;
}
