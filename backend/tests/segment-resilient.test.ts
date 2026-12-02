import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCash, saveCashDraft } from '../src/modules/cuadres/cuadre.service.js';
import { asDb, createMemoryDb, type MemoryDb } from './support/memory-db.js';
import { arqueoPayload, cajero, seedUsers } from './support/day-fixtures.js';

let memory: MemoryDb;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-23T20:00:00.000Z'));
  memory = createMemoryDb();
  seedUsers(memory);
});

/**
 * Regresión: el 2º arqueo llega con el id del día ya enviado (el 1er arqueo
 * actualiza el borrador en sitio). Si findSubmittedDay no casa el día por
 * fecha/cajero, antes salía "Este cuadre ya no es un borrador" y no se enviaba.
 * Ahora el id abierto continúa el día.
 */
describe('segundo arqueo resiliente', () => {
  it('continúa el día aunque findSubmittedDay no lo case', async () => {
    const db = asDb(memory);
    const d1 = await saveCashDraft(db, cajero, arqueoPayload(memory, { cashBills: 1 }));
    const day = await createCash(db, cajero, { ...arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '15:00', cashBills: 1 }), draft_id: d1.id });
    expect(day.id).toBe(d1.id);

    // Desajuste: el día quedó con otra fecha; el frontend sigue mandando la original.
    const row = memory.tables.cashClosing.find((r) => r.id === day.id);
    if (row) row.date = '2026-11-22';

    // auto-guardado del 2º arqueo con el id "pegado" → no debe romper
    await expect(saveCashDraft(db, cajero, { ...arqueoPayload(memory, { cashBills: 1 }), id: day.id })).resolves.toBeTruthy();

    // envío del cierre → debe añadir el 2º arqueo al mismo día
    const closed = await createCash(db, cajero, { ...arqueoPayload(memory, { tramo: 'cierre', timeLabel: '23:00', cashBills: 1 }), draft_id: day.id });
    expect(closed.id).toBe(day.id);
    expect(closed.segments?.length).toBe(2);
  });
});
