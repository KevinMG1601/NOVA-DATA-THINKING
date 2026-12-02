import type { Employee } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import { env } from '../../config/env.js';
import { deleteFirebaseAccount, firebaseUserExists, getFirebaseAccount, provisionFirebaseUser, updateFirebaseAccount } from '../../config/firebase.js';
import { requireRole } from '../../shared/access.js';
import { hexId, text } from '../../shared/dates.js';
import { AppError, ensure } from '../../shared/errors.js';
import { money } from '../../shared/money.js';
import { asNumber } from '../../shared/serialize.js';
import { LOSS_READ, ROLES, type AuthUser, type Role } from '../../shared/types.js';
import { writeAudit } from '../audit/audit.service.js';
import { toAuthUser } from '../users/user.repository.js';
import { normalizeDocument, parseEmployeeCsv } from './employee-import.js';
import { parseProductCsv } from './product-import.js';

export function serializeEmployee(row: Employee) {
  return {
    id: row.id,
    name: row.name,
    branch: row.branch,
    job: row.job,
    zone: row.zone,
    document: row.document,
    siigo_contract: row.siigoContract,
    active: row.active,
  };
}

export async function listUsers(db: DbClient, user: AuthUser) {
  const rows = await db.user.findMany({ orderBy: { name: 'asc' } });
  if (user.role === 'superadmin' && !env.demo) {
    await backfillMissingEmails(db, rows);
  }
  const mapped = rows.map(toAuthUser);
  if (user.role === 'superadmin') return mapped;
  const scoped = mapped.filter((item) => item.branches.some((branch) => user.branches.includes(branch)));
  return user.role === 'cajero' ? scoped.filter((item) => item.id === user.id) : scoped;
}

export async function listBranches(db: DbClient, user: AuthUser) {
  const rows = await db.branch.findMany({ orderBy: { name: 'asc' } });
  return user.role === 'superadmin' ? rows : rows.filter((item) => user.branches.includes(item.id));
}

export async function listEmployees(db: DbClient, user: AuthUser) {
  requireRole(user, LOSS_READ);
  const rows = await db.employee.findMany({ orderBy: { name: 'asc' } });
  const scoped = user.role === 'superadmin' ? rows : rows.filter((item) => user.branches.includes(item.branch));
  return scoped.map(serializeEmployee);
}

export async function listProducts(db: DbClient, user: AuthUser) {
  requireRole(user, LOSS_READ);
  const rows = await db.product.findMany({ orderBy: { name: 'asc' } });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    unit: row.unit,
    price_cents: asNumber(row.priceCents) ?? 0,
    price_unit_cents: asNumber(row.priceUnitCents),
    price_kg_cents: asNumber(row.priceKgCents),
    active: row.active,
  }));
}

export async function saveCatalog(db: DbClient, user: AuthUser, kind: string, data: Record<string, unknown>) {
  requireRole(user, kind === 'products' ? ['ingeniera'] : ['superadmin']);
  ensure(['products', 'employees', 'users', 'branches'].includes(kind), 'Catálogo inválido.');
  const key = typeof data.id === 'string' && data.id ? data.id : hexId();
  if (kind === 'products') {
    const before = await db.product.findUnique({ where: { id: key } });
    const unitPrice = money(data.price_unit);
    const kgPrice = money(data.price_kg);
    ensure(unitPrice > 0 && kgPrice > 0, 'Define los dos precios: por unidad y por kilo, mayores que cero.');
    const saved = await db.product.upsert({
      where: { id: key },
      create: {
        id: key,
        name: text(data.name, 'Nombre', 150),
        unit: 'unidad',
        priceCents: BigInt(unitPrice),
        priceUnitCents: BigInt(unitPrice),
        priceKgCents: BigInt(kgPrice),
        active: data.active === undefined ? true : data.active === true,
      },
      update: {
        name: text(data.name, 'Nombre', 150),
        unit: 'unidad',
        priceCents: BigInt(unitPrice),
        priceUnitCents: BigInt(unitPrice),
        priceKgCents: BigInt(kgPrice),
        active: data.active === undefined ? true : data.active === true,
      },
    });
    const item = {
      id: saved.id,
      name: saved.name,
      unit: saved.unit,
      price_cents: asNumber(saved.priceCents) ?? 0,
      price_unit_cents: asNumber(saved.priceUnitCents),
      price_kg_cents: asNumber(saved.priceKgCents),
      active: saved.active,
    };
    await writeAudit(db, user, 'products.save', item, before);
    return item;
  }
  if (kind === 'employees') {
    return saveEmployee(db, user, data, key);
  }
  if (kind === 'users') {
    return saveUser(db, user, data);
  }
  const before = await db.branch.findUnique({ where: { id: key } });
  const saved = await db.branch.upsert({
    where: { id: key },
    create: { id: key, name: text(data.name, 'Nombre', 150) },
    update: { name: text(data.name, 'Nombre', 150) },
  });
  await writeAudit(db, user, 'branches.save', saved, before);
  if (!user.branches.includes(saved.id)) {
    const previous = { ...user };
    user.branches.push(saved.id);
    await db.user.update({ where: { id: user.id }, data: { branches: user.branches } });
    await writeAudit(db, user, 'users.branch_added', user, previous);
  }
  return saved;
}

const IMPORT_CHUNK_SIZE = 50;

export async function importEmployees(db: DbClient, user: AuthUser, data: Record<string, unknown>) {
  requireRole(user, ['superadmin']);
  ensure(typeof data.csv === 'string', 'Adjunta un archivo CSV o TXT.');
  const branches = await db.branch.findMany();
  const parsed = parseEmployeeCsv(data.csv, branches);
  const created: string[] = [];
  const updated: string[] = [];

  for (let i = 0; i < parsed.rows.length; i += IMPORT_CHUNK_SIZE) {
    const chunk = parsed.rows.slice(i, i + IMPORT_CHUNK_SIZE);
    const documents = chunk.map((row) => row.document);
    const existingEmployees = await db.employee.findMany({
      where: { document: { in: documents } },
    });
    const existingMap = new Map(existingEmployees.map((emp) => [emp.document, emp]));

    for (const row of chunk) {
      const existing = existingMap.get(row.document);
      const payload = {
        name: text(row.name, 'Nombre', 150),
        branch: row.branchId,
        document: row.document,
        siigoContract: optionalText(row.siigoContract, 'Contrato Siigo', 60),
        job: existing?.job || 'Sin asignar',
        zone: existing?.zone === 'Cocina' ? 'Cocina' : 'Servicio',
        active: existing?.active ?? true,
      };
      if (existing) {
        const saved = await db.employee.update({ where: { id: existing.id }, data: payload });
        updated.push(saved.id);
        await writeAudit(db, user, 'employees.import_update', serializeEmployee(saved), serializeEmployee(existing));
      } else {
        const saved = await db.employee.create({
          data: { id: hexId(), ...payload },
        });
        created.push(saved.id);
        await writeAudit(db, user, 'employees.import_create', serializeEmployee(saved));
      }
    }
  }
  return {
    created: created.length,
    updated: updated.length,
    errors: parsed.errors,
  };
}

export async function importProducts(db: DbClient, user: AuthUser, data: Record<string, unknown>) {
  requireRole(user, ['ingeniera']);
  ensure(typeof data.csv === 'string', 'Adjunta un archivo CSV o TXT.');
  const parsed = parseProductCsv(data.csv);
  const created: string[] = [];
  const updated: string[] = [];

  for (let i = 0; i < parsed.rows.length; i += IMPORT_CHUNK_SIZE) {
    const chunk = parsed.rows.slice(i, i + IMPORT_CHUNK_SIZE);
    const existingProducts = await db.product.findMany({
      where: { name: { in: chunk.map((r) => r.name), mode: 'insensitive' } },
    });
    const existingMap = new Map(existingProducts.map((p) => [p.name.toLowerCase(), p]));

    for (const row of chunk) {
      const existing = existingMap.get(row.name.toLowerCase());
      const payload = {
        name: text(row.name, 'Nombre', 150),
        unit: 'unidad' as const,
        priceCents: BigInt(row.priceUnit),
        priceUnitCents: BigInt(row.priceUnit),
        priceKgCents: BigInt(row.priceKg),
        active: row.active,
      };
      if (existing) {
        const saved = await db.product.update({ where: { id: existing.id }, data: payload });
        updated.push(saved.id);
        await writeAudit(db, user, 'products.import_update', saved);
      } else {
        const saved = await db.product.create({
          data: { id: hexId(), ...payload },
        });
        created.push(saved.id);
        await writeAudit(db, user, 'products.import_create', saved);
      }
    }
  }
  return {
    created: created.length,
    updated: updated.length,
    errors: parsed.errors,
  };
}

async function saveEmployee(db: DbClient, user: AuthUser, data: Record<string, unknown>, key: string) {
  const before = await db.employee.findUnique({ where: { id: key } });
  const branch = await db.branch.findUnique({ where: { id: String(data.branch ?? '') } });
  ensure(branch, 'Sede inválida.');
  const zone = data.zone === 'Cocina' || data.zone === 'Servicio' ? data.zone : (before?.zone === 'Cocina' ? 'Cocina' : 'Servicio');
  const document = parseDocument(data.document ?? data.cc);
  if (document) {
    const duplicate = await db.employee.findFirst({ where: { document, NOT: { id: key } } });
    ensure(!duplicate, `Ya existe un responsable con la cédula ${document}.`);
  }
  const saved = await db.employee.upsert({
    where: { id: key },
    create: {
      id: key,
      name: text(data.name, 'Nombre', 150),
      branch: branch.id,
      job: optionalText(data.job, 'Cargo', 100) || 'Sin asignar',
      zone,
      document,
      siigoContract: optionalText(data.siigo_contract ?? data.siigoContract, 'Contrato Siigo', 60),
      active: data.active === undefined ? true : data.active === true,
    },
    update: {
      name: text(data.name, 'Nombre', 150),
      branch: branch.id,
      job: optionalText(data.job, 'Cargo', 100) || 'Sin asignar',
      zone,
      document,
      siigoContract: optionalText(data.siigo_contract ?? data.siigoContract, 'Contrato Siigo', 60),
      active: data.active === undefined ? true : data.active === true,
    },
  });
  const item = serializeEmployee(saved);
  await writeAudit(db, user, 'employees.save', item, before ? serializeEmployee(before) : null);
  return item;
}

export async function deleteAppUser(db: DbClient, user: AuthUser, id: string) {
  requireRole(user, ['superadmin']);
  const uid = String(id || '').trim();
  ensure(Boolean(uid), 'Usuario no encontrado.');
  ensure(uid !== user.id, 'No puedes eliminar tu propio acceso.');
  const existing = await db.user.findUnique({ where: { id: uid } });
  ensure(Boolean(existing), 'Usuario no encontrado.');
  try {
    await db.pushToken.deleteMany({ where: { userId: uid } });
    await db.notificationRead.deleteMany({ where: { userId: uid } });
    await db.user.delete({ where: { id: uid } });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('No se puede eliminar porque tiene cuadres, gastos, evidencias o bajas. Inhabilítalo.');
  }
  await writeAudit(db, user, 'users.delete', { id: uid }, existing ? toAuthUser(existing) : null);
  if (!env.demo) {
    await deleteFirebaseAccount(uid);
  }
  return { ok: true, id: uid };
}

async function saveUser(db: DbClient, user: AuthUser, data: Record<string, unknown>) {
  ensure(typeof data.role === 'string' && ROLES.includes(data.role as Role), 'Rol inválido.');
  const branches = data.branches;
  ensure(Array.isArray(branches) && branches.length > 0, 'Sedes inválidas.');
  for (const branch of branches) {
    ensure(typeof branch === 'string' && (await db.branch.findUnique({ where: { id: branch } })), 'Sedes inválidas.');
  }
  const existingId = typeof data.id === 'string' && data.id ? data.id : '';
  const requestedUid = parseOptionalUid(data.uid);
  const isCreate = !existingId;
  const name = text(data.name, 'Nombre', 150);
  const email = parseEmail(data.email);
  const password = typeof data.password === 'string' ? data.password.trim() : '';
  const active = data.active === undefined ? true : data.active === true;
  if (isCreate) {
    ensure(password.length >= 8, 'La contraseña debe tener al menos 8 caracteres.');
  } else if (password) {
    ensure(password.length >= 8, 'La contraseña debe tener al menos 8 caracteres.');
  }

  let uid = existingId;
  let linkedExisting = false;
  if (isCreate) {
    if (env.demo) {
      uid = requestedUid || hexId();
    } else {
      const provisioned = await provisionFirebaseUser({
        ...(requestedUid ? { uid: requestedUid } : {}),
        email,
        password,
        displayName: name,
        disabled: !active,
      });
      uid = provisioned.uid;
      linkedExisting = !provisioned.created;
      const orphan = email
        ? await db.user.findFirst({ where: { email, id: { not: uid } } })
        : null;
      if (orphan) {
        await reassignUserId(db, orphan.id, uid);
      }
    }
  } else if (requestedUid && requestedUid !== existingId) {
    ensure(existingId !== user.id, 'No puedes modificar tu propio acceso.');
    await reassignUserId(db, existingId, requestedUid);
    uid = requestedUid;
  }
  if (!isCreate && !env.demo) {
    const existsInFirebase = await firebaseUserExists(uid);
    if (!existsInFirebase) {
      const repairEmail = email || (await db.user.findUnique({ where: { id: uid } }))?.email || '';
      ensure(Boolean(repairEmail && password), 'Esta cuenta no existe en Firebase. Escribe el correo y una contraseña para crearla de verdad.');
      const provisioned = await provisionFirebaseUser({
        uid,
        email: repairEmail,
        password,
        displayName: name,
        disabled: !active,
      });
      if (provisioned.uid !== uid) {
        await reassignUserId(db, uid, provisioned.uid);
        uid = provisioned.uid;
      }
      linkedExisting = !provisioned.created;
    } else {
      await updateFirebaseAccount(uid, {
        displayName: name,
        email,
        ...(password ? { password } : {}),
        disabled: !active,
      });
    }
  }

  ensure(uid !== user.id, 'No puedes modificar tu propio acceso.');
  const emailClash = await db.user.findFirst({ where: { email, id: { not: uid } } });
  ensure(!emailClash, 'Ese correo ya está asignado a otro usuario.');
  const before = await db.user.findUnique({ where: { id: uid } });
  const saved = await db.user.upsert({
    where: { id: uid },
    create: {
      id: uid,
      name,
      email,
      role: data.role,
      branches,
      active,
    },
    update: {
      name,
      email,
      role: data.role,
      branches,
      active,
    },
  });
  const item = toAuthUser(saved);
  await writeAudit(db, user, 'users.save', item, before ? toAuthUser(before) : null);
  return {
    ...item,
    created: isCreate && !before,
    linked_existing: linkedExisting,
  };
}

function parseDocument(value: unknown): string {
  const document = normalizeDocument(String(value ?? ''));
  if (!document) throw new AppError('La cédula es obligatoria.');
  ensure(/^\d{5,15}$/.test(document), 'La cédula debe tener entre 5 y 15 dígitos.');
  return document;
}

async function backfillMissingEmails(db: DbClient, rows: Array<{ id: string; email: string }>) {
  const missing = rows.filter((row) => !row.email.trim());
  if (!missing.length) return;
  await Promise.all(missing.map(async (row) => {
    try {
      const account = await getFirebaseAccount(row.id);
      if (!account?.email) return;
      await db.user.update({ where: { id: row.id }, data: { email: account.email } });
      row.email = account.email;
    } catch {
      return;
    }
  }));
}

function parseOptionalUid(value: unknown): string {
  const uid = String(value ?? '').trim();
  if (!uid) return '';
  ensure(uid.length >= 6 && uid.length <= 128 && !/\s/.test(uid), 'El UID debe tener entre 6 y 128 caracteres, sin espacios.');
  return uid;
}

function parseEmail(value: unknown): string {
  const email = String(value ?? '').trim().toLowerCase();
  ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Escribe un correo válido.');
  return email;
}

function optionalText(value: unknown, label: string, limit: number): string {
  if (value == null || String(value).trim() === '') return '';
  return text(String(value), label, limit);
}

async function reassignUserId(db: DbClient, from: string, to: string) {
  if (!from || !to || from === to) return;
  const clash = await db.user.findUnique({ where: { id: to } });
  if (clash) {
    throw new AppError('Ese correo ya tiene una cuenta válida. Inhabilita el usuario que quedó con UID inventado.');
  }
  await db.$executeRaw`UPDATE users SET id = ${to} WHERE id = ${from}`;
}
