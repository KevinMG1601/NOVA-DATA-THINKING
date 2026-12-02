import { describe, expect, it } from 'vitest';
import type { DbClient } from '../src/config/database.js';
import { listCash, listOwnDrafts } from '../src/modules/cuadres/cuadre.repository.js';
import { isVisible } from '../src/shared/access.js';
import { CASH_CREATED, CASH_DRAFT, type AuthUser } from '../src/shared/types.js';

function user(partial: Pick<AuthUser, 'id' | 'role'> & Partial<AuthUser>): AuthUser {
  return {
    name: partial.id,
    email: `${partial.id}@test.local`,
    branches: ['norte'],
    active: true,
    ...partial,
  };
}

const admin = user({ id: 'admin', role: 'administrador' });
const cashier = user({ id: 'cajero', role: 'cajero' });
const superadmin = user({ id: 'root', role: 'superadmin' });

describe('visibilidad de borradores', () => {
  it('el borrador lo ven el creador y el cajero asignado', () => {
    const draft = { branch: 'norte', cashier: 'cajero', status: CASH_DRAFT, createdBy: 'admin' };
    expect(isVisible(admin, draft, 'cash')).toBe(true);
    expect(isVisible(cashier, draft, 'cash')).toBe(true);
    expect(isVisible(user({ id: 'teso', role: 'tesoreria' }), draft, 'cash')).toBe(false);
    expect(isVisible(superadmin, draft, 'cash')).toBe(true);
  });

  it('un borrador viejo sin autor sigue siendo del cajero asignado', () => {
    const draft = { branch: 'norte', cashier: 'cajero', status: CASH_DRAFT, createdBy: null };
    expect(isVisible(cashier, draft, 'cash')).toBe(true);
    expect(isVisible(admin, draft, 'cash')).toBe(false);
    expect(isVisible(superadmin, draft, 'cash')).toBe(true);
    expect(isVisible(superadmin, { ...draft, branch: 'sur' }, 'cash')).toBe(true);
  });

  it('un cuadre enviado sigue visible para su sede', () => {
    const sent = { branch: 'norte', cashier: 'cajero', status: CASH_CREATED, createdBy: 'cajero' };
    expect(isVisible(cashier, sent, 'cash')).toBe(true);
    expect(isVisible(admin, sent, 'cash')).toBe(true);
    expect(isVisible(superadmin, sent, 'cash')).toBe(true);
    expect(isVisible(user({ id: 'otro', role: 'cajero' }), sent, 'cash')).toBe(false);
  });
});

function cashDb(rows: Array<Record<string, unknown>>) {
  const matches = (row: Record<string, unknown>, where: Record<string, unknown>): boolean => {
    if (where.OR && Array.isArray(where.OR)) {
      const { OR, ...rest } = where;
      return OR.some((item) => matches(row, item as Record<string, unknown>)) && matches(row, rest);
    }
    return Object.entries(where).every(([key, expected]) => {
      if (expected && typeof expected === 'object' && 'in' in expected) return (expected.in as unknown[]).includes(row[key]);
      if (expected && typeof expected === 'object' && 'not' in expected) return row[key] !== expected.not;
      return row[key] === expected;
    });
  };
  return {
    cashClosing: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => rows.filter((row) => matches(row, where)),
    },
  } as unknown as DbClient;
}

describe('listado de borradores', () => {
  const rows = [
    { id: 'mio', branch: 'norte', cashier: 'cajero', status: CASH_DRAFT, createdBy: 'cajero', createdAt: '2' },
    { id: 'ajeno', branch: 'sur', cashier: 'otro', status: CASH_DRAFT, createdBy: 'admin', createdAt: '1' },
    { id: 'asignado', branch: 'norte', cashier: 'cajero', status: CASH_DRAFT, createdBy: 'admin', createdAt: '0' },
    { id: 'enviado', branch: 'norte', cashier: 'cajero', status: CASH_CREATED, createdBy: 'cajero', createdAt: '3' },
  ];

  it('el superadmin lista borradores de todas las sedes y puede abrirlos', async () => {
    const db = cashDb(rows);
    const listed = await listCash(db, superadmin);
    expect(listed.map((row) => row.id).sort()).toEqual(['ajeno', 'asignado', 'enviado', 'mio']);
    const drafts = await listOwnDrafts(db, superadmin);
    expect(drafts.map((row) => row.id)).toEqual(['mio', 'ajeno', 'asignado']);
    expect(isVisible(superadmin, { branch: 'sur', cashier: 'otro', status: CASH_DRAFT, createdBy: 'admin' }, 'cash')).toBe(true);
  });

  it('el cajero ve el borrador que le asignó un admin y el propio', async () => {
    const db = cashDb(rows);
    expect((await listCash(db, cashier)).map((row) => row.id)).toEqual(['enviado']);
    expect((await listOwnDrafts(db, cashier)).map((row) => row.id).sort()).toEqual(['asignado', 'mio']);
    expect(isVisible(cashier, { branch: 'norte', cashier: 'cajero', status: CASH_DRAFT, createdBy: 'admin' }, 'cash')).toBe(true);
    expect(isVisible(cashier, { branch: 'sur', cashier: 'otro', status: CASH_DRAFT, createdBy: 'admin' }, 'cash')).toBe(false);
  });

  it('el administrador no ve borradores ajenos de otra sede', async () => {
    const db = cashDb(rows);
    expect((await listCash(db, admin)).map((row) => row.id)).toEqual(['enviado']);
    expect((await listOwnDrafts(db, admin)).map((row) => row.id)).toEqual(['asignado']);
    expect(isVisible(admin, { branch: 'sur', cashier: 'otro', status: CASH_DRAFT, createdBy: 'admin' }, 'cash')).toBe(false);
  });
});
