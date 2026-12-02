import { describe, expect, it } from 'vitest';
import { inAdminQueue, inTreasuryQueue, lockedForEdits, salesLockedForReview, blocksTreasuryConfirm } from '../src/shared/cash-status.js';
import { CASH_CONFIRMED, CASH_CREATED, CASH_RESUBMITTED, CASH_REVIEWED } from '../src/shared/types.js';

describe('colas de revisión', () => {
  it('el reenvío vuelve al revisor de origen', () => {
    expect(inAdminQueue({ status: CASH_CREATED })).toBe(true);
    expect(inAdminQueue({ status: CASH_RESUBMITTED, reviewReturnTo: 'admin' })).toBe(true);
    expect(inTreasuryQueue({ status: CASH_RESUBMITTED, reviewReturnTo: 'treasury' })).toBe(true);
    expect(inTreasuryQueue({ status: CASH_REVIEWED })).toBe(true);
    expect(inAdminQueue({ status: CASH_RESUBMITTED, reviewReturnTo: 'treasury' })).toBe(false);
  });

  it('un cuadre confirmado queda bloqueado sin permiso de override', () => {
    expect(lockedForEdits(CASH_CONFIRMED)).toBe(true);
    expect(lockedForEdits(CASH_CONFIRMED, true)).toBe(false);
    expect(lockedForEdits(CASH_CREATED)).toBe(false);
  });

  it('después de enviar ventas el administrador no las cambia, salvo Tesorería', () => {
    expect(salesLockedForReview(150000, 'administrador')).toBe(true);
    expect(salesLockedForReview(0, 'administrador')).toBe(true);
    expect(salesLockedForReview(null, 'administrador')).toBe(false);
    expect(salesLockedForReview(150000, 'superadmin')).toBe(false);
  });

  it('Tesorería puede confirmar cuando la corrección ya fue respondida', () => {
    expect(blocksTreasuryConfirm('Abierta')).toBe(true);
    expect(blocksTreasuryConfirm('Leída')).toBe(true);
    expect(blocksTreasuryConfirm('Respondida')).toBe(false);
    expect(blocksTreasuryConfirm('Resuelta')).toBe(false);
  });
});
