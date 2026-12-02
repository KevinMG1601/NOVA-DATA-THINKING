import { Prisma } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import { nowIso } from '../../shared/dates.js';
import { ensure, AppError } from '../../shared/errors.js';
import { requirePermission } from '../../shared/permissions.js';
import { decryptSecret, encryptSecret } from '../../shared/crypto.js';
import type { AuthUser } from '../../shared/types.js';
import { writeAudit } from '../audit/audit.service.js';
import { DEFAULT_NIGHT_CLOSE_TIME, DEFAULT_OPENING_TIME, type EpicoConnKind, type EpicoSede } from './epico.config.js';

export const EPICO_INTEGRATIONS_KEY = 'epico_integrations';
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

function hhmm(value: unknown, fallback: string): string {
  return typeof value === 'string' && HHMM.test(value) ? value : fallback;
}

function asKind(value: unknown): EpicoConnKind {
  return value === 'mysql' ? 'mysql' : 'web';
}

/** Registro tal como se guarda (la clave va cifrada). */
interface StoredIntegration {
  branchId: string;
  nombre: string;
  baseUrl: string;
  username: string;
  passwordEnc: string;
  enabled: boolean;
  openingTime: string;
  nightCloseTime: string;
  kind: EpicoConnKind;
  mysqlHost: string;
  mysqlPort: number;
  mysqlDatabase: string;
}

/** Vista pública: nunca expone la contraseña. */
export interface IntegrationView {
  branchId: string;
  nombre: string;
  baseUrl: string;
  username: string;
  hasPassword: boolean;
  enabled: boolean;
  openingTime: string;
  nightCloseTime: string;
  kind: EpicoConnKind;
  mysqlHost: string;
  mysqlPort: number;
  mysqlDatabase: string;
}

function toView(row: StoredIntegration): IntegrationView {
  return {
    branchId: row.branchId,
    nombre: row.nombre,
    baseUrl: row.baseUrl,
    username: row.username,
    hasPassword: Boolean(row.passwordEnc),
    enabled: row.enabled,
    openingTime: row.openingTime,
    nightCloseTime: row.nightCloseTime,
    kind: row.kind,
    mysqlHost: row.mysqlHost,
    mysqlPort: row.mysqlPort,
    mysqlDatabase: row.mysqlDatabase,
  };
}

function parseStored(value: unknown): StoredIntegration[] {
  if (!Array.isArray(value)) return [];
  const out: StoredIntegration[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.branchId !== 'string' || typeof r.baseUrl !== 'string') continue;
    out.push({
      branchId: r.branchId,
      nombre: typeof r.nombre === 'string' ? r.nombre : r.branchId,
      baseUrl: r.baseUrl,
      username: typeof r.username === 'string' ? r.username : '',
      passwordEnc: typeof r.passwordEnc === 'string' ? r.passwordEnc : '',
      enabled: r.enabled !== false,
      openingTime: hhmm(r.openingTime, DEFAULT_OPENING_TIME),
      nightCloseTime: hhmm(r.nightCloseTime, DEFAULT_NIGHT_CLOSE_TIME),
      kind: asKind(r.kind),
      mysqlHost: typeof r.mysqlHost === 'string' ? r.mysqlHost : '',
      mysqlPort: Number.isInteger(r.mysqlPort) ? Number(r.mysqlPort) : 3306,
      mysqlDatabase: typeof r.mysqlDatabase === 'string' ? r.mysqlDatabase : '',
    });
  }
  return out;
}

async function readStored(db: DbClient): Promise<StoredIntegration[]> {
  const row = await db.appSetting.findUnique({ where: { key: EPICO_INTEGRATIONS_KEY } });
  return parseStored(row?.value);
}

async function writeStored(db: DbClient, user: AuthUser, rows: StoredIntegration[], previous: IntegrationView[]): Promise<void> {
  await db.appSetting.upsert({
    where: { key: EPICO_INTEGRATIONS_KEY },
    create: { key: EPICO_INTEGRATIONS_KEY, value: rows as unknown as Prisma.InputJsonValue, updatedAt: nowIso(), updatedBy: user.id },
    update: { value: rows as unknown as Prisma.InputJsonValue, updatedAt: nowIso(), updatedBy: user.id },
  });
  // Auditoría sin contraseñas.
  await writeAudit(db, user, 'settings.epico_integrations', { id: EPICO_INTEGRATIONS_KEY, integrations: rows.map(toView) }, { integrations: previous });
}

/** El nombre guardado en la integración se queda viejo si la sede se renombra. Se muestra el de la sede. */
async function currentNames(db: DbClient, branchIds: string[]): Promise<Map<string, string>> {
  if (!branchIds.length) return new Map();
  const branches = await db.branch.findMany({
    where: { id: { in: branchIds } },
    select: { id: true, name: true },
  });
  return new Map(branches.map((branch) => [branch.id, branch.name]));
}

function withCurrentName<T extends { branchId: string; nombre: string }>(row: T, names: Map<string, string>): T {
  const name = names.get(row.branchId);
  return name ? { ...row, nombre: name } : row;
}

/** Lista las integraciones (sin contraseña) — para la pantalla de configuración. */
export async function listIntegrations(db: DbClient, user: AuthUser): Promise<IntegrationView[]> {
  requirePermission(user, 'manage_app_settings');
  const rows = await readStored(db);
  const names = await currentNames(db, rows.map((row) => row.branchId));
  return rows.map((row) => toView(withCurrentName(row, names)));
}

export interface SaveIntegrationInput {
  branchId: string;
  baseUrl: string;
  username: string;
  password?: string; // opcional al editar: si se omite, se conserva la actual
  enabled?: boolean;
  openingTime?: string;
  nightCloseTime?: string;
  kind?: EpicoConnKind;
  mysqlHost?: string;
  mysqlPort?: number;
  mysqlDatabase?: string;
}

/** Crea o actualiza la integración de una sede. */
export async function saveIntegration(db: DbClient, user: AuthUser, input: SaveIntegrationInput): Promise<IntegrationView> {
  requirePermission(user, 'manage_app_settings');
  const branchId = String(input.branchId ?? '').trim();
  const kind = asKind(input.kind);
  const baseUrl = String(input.baseUrl ?? '').trim().replace(/\/+$/, '');
  const username = String(input.username ?? '').trim();
  const mysqlHost = String(input.mysqlHost ?? '').trim();
  const mysqlDatabase = String(input.mysqlDatabase ?? '').trim();
  const mysqlPort = Number.isInteger(input.mysqlPort) && Number(input.mysqlPort) > 0 ? Number(input.mysqlPort) : 3306;
  ensure(branchId, 'Falta la sede.');
  ensure(username, 'Falta el usuario.');
  if (kind === 'web') {
    ensure(/^https?:\/\/.+/.test(baseUrl), 'La URL del servidor debe empezar por http(s)://.');
  } else {
    ensure(mysqlHost, 'Falta el host del MySQL (ej. 127.0.0.1 del túnel).');
    ensure(mysqlDatabase, 'Falta el nombre de la base MySQL.');
  }

  const branch = await db.branch.findUnique({ where: { id: branchId } });
  ensure(branch, 'La sede no existe.', 404, 'BRANCH_NOT_FOUND');

  const rows = await readStored(db);
  const previous = rows.map(toView);
  const existing = rows.find((r) => r.branchId === branchId);

  const password = typeof input.password === 'string' ? input.password : '';
  if (!existing) {
    ensure(password.length > 0, 'La contraseña es obligatoria al crear la integración.');
  }
  const passwordEnc = password.length > 0 ? encryptSecret(password) : existing!.passwordEnc;

  const next: StoredIntegration = {
    branchId,
    nombre: branch!.name,
    baseUrl: baseUrl || existing?.baseUrl || 'https://local.mysql',
    username,
    passwordEnc,
    enabled: input.enabled ?? existing?.enabled ?? true,
    openingTime: hhmm(input.openingTime, existing?.openingTime ?? DEFAULT_OPENING_TIME),
    nightCloseTime: hhmm(input.nightCloseTime, existing?.nightCloseTime ?? DEFAULT_NIGHT_CLOSE_TIME),
    kind,
    mysqlHost: mysqlHost || existing?.mysqlHost || '',
    mysqlPort,
    mysqlDatabase: mysqlDatabase || existing?.mysqlDatabase || '',
  };
  const updated = existing ? rows.map((r) => (r.branchId === branchId ? next : r)) : [...rows, next];
  await writeStored(db, user, updated, previous);
  return toView(next);
}

export async function deleteIntegration(db: DbClient, user: AuthUser, branchId: string): Promise<{ ok: true }> {
  requirePermission(user, 'manage_app_settings');
  const rows = await readStored(db);
  const previous = rows.map(toView);
  const updated = rows.filter((r) => r.branchId !== branchId);
  ensure(updated.length !== rows.length, 'No hay integración para esa sede.', 404);
  await writeStored(db, user, updated, previous);
  return { ok: true };
}

/** Carga una sede lista para el cliente (con contraseña descifrada). Para uso interno. */
export async function loadSede(db: DbClient, branchId: string): Promise<EpicoSede> {
  const row = (await readStored(db)).find((r) => r.branchId === branchId);
  if (!row) throw new AppError(`La sede "${branchId}" no está configurada en Epico.`, 404, 'EPICO_SEDE_NOT_CONFIGURED');
  const current = withCurrentName(row, await currentNames(db, [branchId]));
  if (!current.enabled) throw new AppError(`La integración de la sede "${current.nombre}" está desactivada.`, 409, 'EPICO_SEDE_DISABLED');
  ensure(current.passwordEnc, 'La sede no tiene contraseña configurada.', 409);
  return toSede(current);
}

function toSede(row: StoredIntegration): EpicoSede {
  return {
    branchId: row.branchId, nombre: row.nombre, baseUrl: row.baseUrl, username: row.username,
    password: decryptSecret(row.passwordEnc), openingTime: row.openingTime, nightCloseTime: row.nightCloseTime,
    kind: row.kind, mysqlHost: row.mysqlHost, mysqlPort: row.mysqlPort, mysqlDatabase: row.mysqlDatabase,
  };
}

/** Todas las sedes activas (con contraseña descifrada). Para el dashboard. */
export async function loadEnabledSedes(db: DbClient): Promise<EpicoSede[]> {
  const rows = (await readStored(db)).filter((r) => r.enabled && r.passwordEnc);
  const names = await currentNames(db, rows.map((row) => row.branchId));
  return rows.map((row) => toSede(withCurrentName(row, names)));
}
