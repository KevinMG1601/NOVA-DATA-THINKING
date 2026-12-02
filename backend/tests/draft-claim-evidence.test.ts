import { describe, expect, it } from 'vitest';
import type { DbClient } from '../src/config/database.js';
import { linkedEvidenceIds, readNotesEvidenceIds, readPhotoIds } from '../src/modules/cuadres/cash-input.js';
import { validateEvidence, validatePhoto } from '../src/modules/evidence/evidence.service.js';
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

const cashier = user({ id: 'cajero', role: 'cajero' });
const OWN = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const ADMIN = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const OTHER = 'cccccccccccccccccccccccccccccccc';
const PDF = 'dddddddddddddddddddddddddddddddd';

function evidenceDb(rows: Array<{ id: string; owner: string; branch: string; mime?: string }>) {
  return {
    evidence: {
      findUnique: async ({ where }: { where: { id: string } }) => rows.find((row) => row.id === where.id) ?? null,
    },
  } as unknown as DbClient;
}

const db = evidenceDb([
  { id: OWN, owner: 'cajero', branch: 'norte', mime: 'image/jpeg' },
  { id: ADMIN, owner: 'admin', branch: 'norte', mime: 'image/jpeg' },
  { id: OTHER, owner: 'otro', branch: 'norte', mime: 'image/jpeg' },
  { id: PDF, owner: 'admin', branch: 'norte', mime: 'application/pdf' },
  { id: 'otra-sede', owner: 'admin', branch: 'sur', mime: 'image/jpeg' },
]);

describe('evidencias al reclamar un borrador', () => {
  it('acepta fotos del admin ya ligadas al borrador que envía el cajero', async () => {
    const allowed = new Set([ADMIN]);
    await expect(validateEvidence(db, cashier, ADMIN, 'norte', true, allowed)).resolves.toBe(ADMIN);
    await expect(validatePhoto(db, cashier, ADMIN, 'norte', allowed)).resolves.toBe(ADMIN);
    await expect(readPhotoIds(db, cashier, [ADMIN], 'norte', allowed)).resolves.toEqual([ADMIN]);
  });

  it('acepta una foto nueva del cajero aunque no esté en el borrador', async () => {
    await expect(validatePhoto(db, cashier, OWN, 'norte', new Set([ADMIN]))).resolves.toBe(OWN);
  });

  it('rechaza un id ajeno que no está en este borrador', async () => {
    await expect(validateEvidence(db, cashier, OTHER, 'norte', true, new Set([ADMIN]))).rejects.toThrow(
      /Adjunta una evidencia propia de esta sede/,
    );
  });

  it('rechaza una foto de otra sede aunque esté listada en el borrador', async () => {
    await expect(validateEvidence(db, cashier, 'otra-sede', 'norte', true, new Set(['otra-sede']))).rejects.toThrow(
      /Adjunta una evidencia propia de esta sede/,
    );
  });

  it('notes_evidence vacío no falla', async () => {
    await expect(readNotesEvidenceIds(db, cashier, { notes_evidence: [] }, 'norte')).resolves.toEqual([]);
    await expect(readNotesEvidenceIds(db, cashier, {}, 'norte', new Set([ADMIN]))).resolves.toEqual([]);
  });

  it('acepta soportes de notas del admin ya ligados al borrador', async () => {
    await expect(readNotesEvidenceIds(db, cashier, { notes_evidence: [PDF] }, 'norte', new Set([PDF]))).resolves.toEqual([PDF]);
  });

  it('rechaza soportes de notas ajenos que no están en el borrador', async () => {
    await expect(readNotesEvidenceIds(db, cashier, { notes_evidence: [OTHER] }, 'norte', new Set([ADMIN]))).rejects.toThrow(
      /Adjunta una evidencia propia de esta sede/,
    );
  });

  it('linkedEvidenceIds junta las fotos persistidas del borrador', () => {
    expect(linkedEvidenceIds({
      evidence: ADMIN,
      cardEvidence: [OWN],
      posEvidence: 'pos1',
      transferEvidence: ['t1'],
      notesEvidence: [PDF],
    })).toEqual(new Set([ADMIN, OWN, 'pos1', 't1', PDF]));
    expect(linkedEvidenceIds(null).size).toBe(0);
  });
});
