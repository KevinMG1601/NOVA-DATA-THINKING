import { describe, expect, it } from 'vitest';
import type { DbClient } from '../src/config/database.js';
import { listCash } from '../src/modules/cuadres/cuadre.repository.js';
import { CASH_CREATED, type AuthUser } from '../src/shared/types.js';

const tesoreria: AuthUser = {
  id: 'teso',
  name: 'Tesorería',
  email: 'teso@test.local',
  role: 'tesoreria',
  branches: ['norte'],
  active: true,
};

function cashDb(rows: Array<Record<string, unknown>>) {
  return {
    cashClosing: {
      findMany: async ({ where = {}, orderBy = [], take }: { where?: Record<string, unknown>; orderBy?: Array<Record<string, 'asc' | 'desc'>>; take?: number }) => {
        const matched = rows.filter((row) => Object.entries(where).every(([key, expected]) => {
          if (expected && typeof expected === 'object' && ('gte' in expected || 'lte' in expected)) {
            const bound = expected as { gte?: string; lte?: string };
            const value = String(row[key]);
            if (bound.gte && value < bound.gte) return false;
            if (bound.lte && value > bound.lte) return false;
            return true;
          }
          if (expected && typeof expected === 'object' && 'not' in expected) return row[key] !== (expected as { not: unknown }).not;
          if (expected && typeof expected === 'object' && 'in' in expected) return (expected as { in: unknown[] }).in.includes(row[key]);
          return row[key] === expected;
        }));
        matched.sort((left, right) => {
          for (const rule of orderBy) {
            for (const [field, direction] of Object.entries(rule)) {
              const result = String(left[field]).localeCompare(String(right[field]));
              if (result !== 0) return direction === 'desc' ? -result : result;
            }
          }
          return 0;
        });
        return take != null ? matched.slice(0, take) : matched;
      },
    },
  } as unknown as DbClient;
}

describe('listado de cuadres por rango', () => {
  it('un mes pedido vuelve completo aunque haya más de 200 cuadres más nuevos', async () => {
    const rows = [
      ...Array.from({ length: 210 }, (_, index) => ({
        id: `nov-${index}`,
        branch: 'norte',
        date: '2026-11-27',
        cashier: 'cajero',
        status: CASH_CREATED,
        createdAt: `2026-11-27T${String(index).padStart(4, '0')}`,
      })),
      { id: 'oct-1', branch: 'norte', date: '2026-10-02', cashier: 'cajero', status: CASH_CREATED, createdAt: '2026-10-02T10:00:00' },
      { id: 'oct-2', branch: 'norte', date: '2026-10-31', cashier: 'cajero', status: CASH_CREATED, createdAt: '2026-10-31T10:00:00' },
    ];
    const db = cashDb(rows);

    const recent = await listCash(db, tesoreria);
    expect(recent).toHaveLength(200);
    expect(recent.some((row) => String(row.date).startsWith('2026-10'))).toBe(false);

    const october = await listCash(db, tesoreria, { from: '2026-10-01', to: '2026-10-31' });
    expect(october.map((row) => row.id).sort()).toEqual(['oct-1', 'oct-2']);
  });
});
