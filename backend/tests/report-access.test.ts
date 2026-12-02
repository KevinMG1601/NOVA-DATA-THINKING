import { describe, expect, it } from 'vitest';
import type { DbClient } from '../src/config/database.js';
import { deleteSavedReport, listSavedReports, readSavedReport } from '../src/modules/cuadres/report.service.js';
import { AppError } from '../src/shared/errors.js';
import type { AuthUser } from '../src/shared/types.js';

function user(role: AuthUser['role'], branches: string[]): AuthUser {
  return { id: role, name: role, email: `${role}@test.local`, role, branches, active: true };
}

function report(id: string, branch: string) {
  return {
    id,
    kind: 'sales',
    title: id,
    fromDate: '2026-09-25',
    toDate: '2026-09-25',
    branch,
    shift: '',
    createdBy: 'root',
    createdAt: '2026-09-25T12:00:00.000Z',
    byteSize: 10,
  };
}

function database(branches: string[]) {
  const rows = [report('aa', 'norte'), report('bb', 'sur'), report('cc', '')];
  const matches = (row: { kind: string; branch: string }, where: { kind?: string; OR?: Array<{ branch: string | { in: string[] } }> }) => {
    if (where.kind && row.kind !== where.kind) return false;
    if (!where.OR) return true;
    return where.OR.some((item) => (typeof item.branch === 'string' ? row.branch === item.branch : item.branch.in.includes(row.branch)));
  };
  return {
    rows,
    db: {
      branch: { findMany: async () => branches.map((id) => ({ id })) },
      savedReport: {
        findMany: async ({ where }: { where: { kind?: string; OR?: Array<{ branch: string | { in: string[] } }> } }) => rows.filter((row) => matches(row, where)),
        findUnique: async ({ where }: { where: { id: string } }) => rows.find((row) => row.id === where.id) ?? null,
        delete: async ({ where }: { where: { id: string } }) => {
          const index = rows.findIndex((row) => row.id === where.id);
          if (index < 0) throw new Error('missing');
          return rows.splice(index, 1)[0];
        },
      },
    } as unknown as DbClient,
  };
}

async function statusOf(action: () => Promise<unknown>): Promise<number> {
  try {
    await action();
    return 200;
  } catch (error) {
    if (error instanceof AppError) return error.status;
    throw error;
  }
}

describe('acceso a PDF guardados', () => {
  const branches = ['norte', 'sur'];
  const treasury = user('tesoreria', ['norte']);
  const treasuryAll = user('tesoreria', ['norte', 'sur']);
  const management = user('gerencia', ['norte']);
  const managementAll = user('gerencia', ['norte', 'sur']);
  const root = user('superadmin', []);

  it('superadmin ve y elimina reportes de cualquier sede, incluida la vacía', async () => {
    const { db, rows } = database(branches);
    expect((await listSavedReports(db, root, 'sales')).map((row) => row.id)).toEqual(['aa', 'bb', 'cc']);
    expect(await statusOf(() => readSavedReport(db, root, 'cc'))).toBe(404);
    expect(await deleteSavedReport(db, root, 'cc')).toEqual({ ok: true });
    expect(rows.map((row) => row.id)).toEqual(['aa', 'bb']);
  });

  it('tesorería ve y elimina solo los de sus sedes, y el de todas si las cubre', async () => {
    const limited = database(branches);
    expect((await listSavedReports(limited.db, treasury, 'sales')).map((row) => row.id)).toEqual(['aa']);
    expect(await statusOf(() => readSavedReport(limited.db, treasury, 'bb'))).toBe(403);
    expect(await statusOf(() => readSavedReport(limited.db, treasury, 'cc'))).toBe(403);
    expect(await statusOf(() => deleteSavedReport(limited.db, treasury, 'bb'))).toBe(403);
    expect(await deleteSavedReport(limited.db, treasury, 'aa')).toEqual({ ok: true });

    const full = database(branches);
    expect((await listSavedReports(full.db, treasuryAll, 'sales')).map((row) => row.id)).toEqual(['aa', 'bb', 'cc']);
    expect(await statusOf(() => readSavedReport(full.db, treasuryAll, 'cc'))).toBe(404);
    expect(await deleteSavedReport(full.db, treasuryAll, 'cc')).toEqual({ ok: true });
  });

  it('gerencia ve los de sus sedes y el API responde 403 si intenta borrar', async () => {
    const limited = database(branches);
    expect((await listSavedReports(limited.db, management, 'sales')).map((row) => row.id)).toEqual(['aa']);
    expect(await statusOf(() => readSavedReport(limited.db, management, 'aa'))).toBe(404);
    expect(await statusOf(() => readSavedReport(limited.db, management, 'cc'))).toBe(403);
    expect(await statusOf(() => deleteSavedReport(limited.db, management, 'aa'))).toBe(403);
    expect(limited.rows.map((row) => row.id)).toEqual(['aa', 'bb', 'cc']);

    const full = database(branches);
    expect((await listSavedReports(full.db, managementAll, 'sales')).map((row) => row.id)).toContain('cc');
    expect(await statusOf(() => deleteSavedReport(full.db, managementAll, 'cc'))).toBe(403);
    expect(full.rows.some((row) => row.id === 'cc')).toBe(true);
  });
});
