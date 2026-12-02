import { describe, expect, it } from 'vitest';
import { shouldRecalculateCashDifference } from '../src/modules/cuadres/correction.service.js';
import { reportBranchFilter } from '../src/modules/cuadres/report.service.js';
import { buildCashierTransferReviews } from '../src/modules/cuadres/transfer-reviews.js';
import { correctionsRequestSchema, correctionRespondSchema } from '../src/modules/validation-schemas.js';
import type { AuthUser } from '../src/shared/types.js';

function user(role: AuthUser['role'], branches: string[]): AuthUser {
  return {
    id: role,
    name: role,
    email: `${role}@test.local`,
    role,
    branches,
    active: true,
  };
}

describe('H1–H5 regresiones', () => {
  describe('H1 solicitar corrección', () => {
    it('acepta el payload vivo del modal', () => {
      expect(() => correctionsRequestSchema.parse({
        assignee_type: 'cashier',
        reason: 'Valor incorrecto',
        fields: ['cash'],
        explanation: 'Revisar billetes de 50 mil',
        due_at: '2026-09-26',
        version: 2,
      })).not.toThrow();
    });
  });

  describe('H2 responder corrección', () => {
    it('acepta el payload vivo del formulario', () => {
      expect(() => correctionRespondSchema.parse({
        response_comment: 'Corregido',
        denominations: { '50000': 1 },
        card: '10000',
        transfer: '5000',
        card_evidence: ['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'],
        version: 5,
      })).not.toThrow();
    });
  });

  describe('H3 fecha en confirmado', () => {
    it('un cambio solo de fecha no recalcula la diferencia', () => {
      expect(shouldRecalculateCashDifference(['date'])).toBe(false);
      expect(shouldRecalculateCashDifference(['notes'])).toBe(false);
    });

    it('cambios de montos o ventas sí recalculan', () => {
      expect(shouldRecalculateCashDifference(['cash'])).toBe(true);
      expect(shouldRecalculateCashDifference(['sales'])).toBe(true);
      expect(shouldRecalculateCashDifference(['date', 'transfer'])).toBe(true);
    });
  });

  describe('H4 reportes superadmin', () => {
    it('sin sede pedida no filtra por branches vacías', () => {
      expect(reportBranchFilter(user('superadmin', []))).toEqual({});
    });

    it('puede pedir cualquier sede explícita', () => {
      expect(reportBranchFilter(user('superadmin', []), 'sede-x')).toEqual({ branch: 'sede-x' });
    });

    it('tesorería sigue limitada a sus sedes', () => {
      expect(reportBranchFilter(user('tesoreria', ['norte', 'sur']))).toEqual({ branch: { in: ['norte', 'sur'] } });
      expect(() => reportBranchFilter(user('tesoreria', ['norte']), 'sur')).toThrow(/acceso a esta sede/);
    });
  });

  describe('H5 transferencias duplicadas', () => {
    it('no infla el total si el mismo evidenceId viene dos veces', () => {
      const built = buildCashierTransferReviews(['a', 'a', 'a'], {
        transfer_items: [{ id: 'a', amount: '10000', label: null }],
      }, { requireAmounts: true });
      expect(built.totalCents).toBe(1000000);
      expect(built.reviews).toHaveLength(1);
    });
  });
});
