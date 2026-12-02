import { vi } from 'vitest';
import type { AuthUser } from '../../src/shared/types.js';
import type { MemoryDb } from './memory-db.js';

export const BRANCH = 'norte';
export const DAY = '2026-11-23';

export const cajero: AuthUser = {
  id: 'cajero-1',
  name: 'Cajera Uno',
  email: 'cajera1@nova.test',
  role: 'cajero',
  branches: [BRANCH],
  active: true,
};

export const admin: AuthUser = {
  id: 'admin-1',
  name: 'Admin Sede',
  email: 'admin1@nova.test',
  role: 'administrador',
  branches: [BRANCH],
  active: true,
};

export const tesoreria: AuthUser = {
  id: 'teso-1',
  name: 'Tesorería',
  email: 'teso1@nova.test',
  role: 'tesoreria',
  branches: [BRANCH],
  active: true,
};

export const superadmin: AuthUser = {
  id: 'super-1',
  name: 'Super',
  email: 'super1@nova.test',
  role: 'superadmin',
  branches: [BRANCH],
  active: true,
};

let photoSeq = 0;

/** Registra una foto subida por el usuario y devuelve su id (32 hex). */
export function seedPhoto(memory: MemoryDb, owner: AuthUser = cajero): string {
  photoSeq += 1;
  const id = photoSeq.toString(16).padStart(32, 'a');
  memory.tables.evidence.push({
    id,
    owner: owner.id,
    branch: BRANCH,
    mime: 'image/jpeg',
    variant: null,
    parentId: null,
    byteSize: 100,
    createdAt: '2026-11-23T12:00:00.000Z',
  });
  return id;
}

export function seedUsers(memory: MemoryDb) {
  for (const user of [cajero, admin, tesoreria, superadmin]) {
    memory.tables.user.push({ id: user.id, name: user.name, role: user.role, active: true });
  }
}

/** Arqueo listo para enviar: efectivo por billetes, datáfono, transferencias con monto y tirilla. */
export function arqueoPayload(memory: MemoryDb, input: {
  tramo?: 'arqueo' | 'cierre';
  timeLabel?: string;
  cashBills?: number;
  card?: number;
  transfers?: number[];
  draftId?: string;
  /** Dueño de las fotos. Por defecto el cajero de prueba. */
  owner?: AuthUser;
  /** No mueve el reloj: el test fija la hora del servidor. */
  keepClock?: boolean;
}) {
  if (input.tramo === 'cierre' && !input.keepClock) vi.advanceTimersByTime(60_000);
  const who = input.owner ?? cajero;
  const transfers = (input.transfers ?? []).map((amount) => ({ id: seedPhoto(memory, who), amount }));
  return {
    branch: BRANCH,
    date: DAY,
    shift: 'Todo el día',
    opening: 0,
    cash: 0,
    card: input.card ?? 0,
    transfer: transfers.reduce((sum, item) => sum + item.amount, 0),
    denominations: { '50000': input.cashBills ?? 0 },
    notes: '',
    evidence: seedPhoto(memory, who),
    card_evidence: [],
    transfer_evidence: transfers.map((item) => item.id),
    transfer_items: transfers.map((item) => ({ id: item.id, amount: String(item.amount), label: null })),
    pos_evidence: seedPhoto(memory, who),
    ...(input.tramo ? { tramo: input.tramo } : {}),
    // El primer arqueo ahora exige hora de cierre; por defecto una válida salvo que el test la fije.
    ...(input.tramo === 'arqueo'
      ? { time_label: input.timeLabel ?? '15:00' }
      : input.timeLabel ? { time_label: input.timeLabel } : {}),
    ...(input.draftId ? { draft_id: input.draftId } : {}),
  };
}
