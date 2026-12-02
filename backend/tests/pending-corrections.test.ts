import { describe, expect, it } from 'vitest';
import type { DbClient } from '../src/config/database.js';
import { correctionNeedsAction, listPendingCorrections, type PendingCorrectionSource } from '../src/modules/cuadres/pending-corrections.js';
import type { AuthUser } from '../src/shared/types.js';

function user(partial: Pick<AuthUser, 'id' | 'role'> & Partial<AuthUser>): AuthUser {
  return {
    name: partial.id,
    email: `${partial.id}@test.local`,
    branches: ['norte'],
    active: true,
    ...partial,
  };
}

function request(partial: Partial<PendingCorrectionSource> & Pick<PendingCorrectionSource, 'id' | 'status' | 'assigneeType'>): PendingCorrectionSource {
  return {
    cashId: 'cash-1',
    assigneeId: 'cajero-1',
    origin: 'admin',
    requesterId: 'admin-1',
    fields: ['cash'],
    cash: { branch: 'norte', cashier: 'cajero-1', date: '2026-09-19', shift: 'Noche', status: 'Corrección solicitada al cajero' },
    ...partial,
  };
}

describe('quién tiene una corrección pendiente', () => {
  const cashier = user({ id: 'cajero-1', role: 'cajero' });
  const admin = user({ id: 'admin-1', role: 'administrador' });
  const treasury = user({ id: 'teso-1', role: 'tesoreria' });
  const management = user({ id: 'gere-1', role: 'gerencia' });

  it('el cajero ve la solicitud abierta que le asignaron y no la de otro', () => {
    const mine = request({ id: 'mia', status: 'Abierta', assigneeType: 'cashier' });
    const other = request({ id: 'ajena', status: 'Abierta', assigneeType: 'cashier', assigneeId: 'otro', cash: { branch: 'norte', cashier: 'otro', date: '2026-09-19', shift: 'Noche' } });
    expect(correctionNeedsAction(cashier, mine)).toBe(true);
    expect(correctionNeedsAction(cashier, other)).toBe(false);
    expect(correctionNeedsAction(cashier, request({ id: 'resuelta', status: 'Resuelta', assigneeType: 'cashier' }))).toBe(false);
  });

  it('el administrador ve la suya y tesorería solo la que ya respondieron', () => {
    const forAdmin = request({
      id: 'admin',
      status: 'Leída',
      assigneeType: 'admin',
      assigneeId: 'admin-1',
      origin: 'treasury',
      fields: ['sales'],
    });
    const answered = request({ id: 'lista', status: 'Respondida', assigneeType: 'cashier', origin: 'treasury' });
    expect(correctionNeedsAction(admin, forAdmin)).toBe(true);
    expect(correctionNeedsAction(admin, answered)).toBe(false);
    expect(correctionNeedsAction(treasury, answered)).toBe(true);
    expect(correctionNeedsAction(treasury, forAdmin)).toBe(false);
    expect(correctionNeedsAction(management, answered)).toBe(false);
  });
});

describe('de la solicitud al recuadro', () => {
  it('entrega al cajero solo su cuadre, con sede, fecha y campos', async () => {
    const rows = [
      request({ id: 'mia', status: 'Abierta', assigneeType: 'cashier', fields: ['cash', 'expenses'] }),
      request({
        id: 'tesoreria',
        status: 'Respondida',
        assigneeType: 'cashier',
        origin: 'treasury',
        cashId: 'cash-2',
        cash: { branch: 'norte', cashier: 'cajero-1', date: '2026-09-20', shift: 'Mañana' },
      }),
      request({
        id: 'otra-sede',
        status: 'Abierta',
        assigneeType: 'cashier',
        cash: { branch: 'sur', cashier: 'cajero-1', date: '2026-09-18', shift: 'Noche' },
      }),
    ];
    const db = {
      correctionRequest: {
        findMany: async () => rows,
      },
    } as unknown as DbClient;
    const items = await listPendingCorrections(db, user({ id: 'cajero-1', role: 'cajero' }));
    expect(items).toEqual([
      {
        id: 'mia',
        cash_id: 'cash-1',
        branch: 'norte',
        date: '2026-09-19',
        shift: 'Noche',
        status: 'Abierta',
        fields: ['cash', 'expenses'],
        origin: 'admin',
        assignee_type: 'cashier',
      },
    ]);
  });

  it('gerencia no recibe solicitudes aunque pueda leer cuadres', async () => {
    const db = {
      correctionRequest: { findMany: async () => { throw new Error('no debía consultar'); } },
    } as unknown as DbClient;
    await expect(listPendingCorrections(db, user({ id: 'gere-1', role: 'gerencia' }))).resolves.toEqual([]);
  });
});
