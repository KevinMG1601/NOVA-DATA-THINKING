import { describe, expect, it } from 'vitest';
import { canClaimCashDraft, submitProvenanceFromDraft } from '../src/modules/cuadres/cash-input.js';
import { shouldRecalculateCashDifference } from '../src/modules/cuadres/correction.service.js';
import { cashCreateSchema, cashDraftSchema } from '../src/modules/validation-schemas.js';
import { CASH_DRAFT } from '../src/shared/types.js';

describe('H7–H13 regresiones', () => {
  describe('H7 procedencia al enviar borrador', () => {
    it('conserva autor, rol y motivo del admin al reclamar el cajero', () => {
      const provenance = submitProvenanceFromDraft(
        { createdBy: 'admin-1', createdByRole: 'administrador', creationReason: 'Cajero ausente' },
        'cajero-1',
        { createdByRole: 'cajero', creationReason: null },
      );
      expect(provenance).toEqual({
        createdBy: 'admin-1',
        createdByRole: 'administrador',
        creationReason: 'Cajero ausente',
      });
    });

    it('usa al usuario actual cuando no hay borrador', () => {
      expect(submitProvenanceFromDraft(null, 'cajero-1', {
        createdByRole: 'cajero',
        creationReason: null,
      })).toEqual({
        createdBy: 'cajero-1',
        createdByRole: 'cajero',
        creationReason: null,
      });
    });
  });

  describe('H8 claim de borrador', () => {
    it('el cajero puede reclamar el borrador que le asignaron', () => {
      expect(canClaimCashDraft({
        status: CASH_DRAFT,
        createdBy: 'admin-1',
        cashier: 'cajero-1',
      }, 'cajero-1')).toBe(true);
    });
  });

  describe('H10 contador de correcciones', () => {
    it('cambiar solo la fecha no cuenta como corrección de valores', () => {
      expect(shouldRecalculateCashDifference(['date'])).toBe(false);
    });
  });

  describe('H13 POS obligatorio al enviar', () => {
    const base = {
      branch: 'norte',
      date: '2026-09-25',
      shift: 'Mañana' as const,
      evidence: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    };

    it('el envío exige pos_evidence', () => {
      expect(() => cashCreateSchema.parse({ ...base, pos_evidence: '' })).toThrow();
      expect(() => cashCreateSchema.parse({ ...base, pos_evidence: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' })).not.toThrow();
    });

    it('el borrador permite pos vacío', () => {
      expect(() => cashDraftSchema.parse({ ...base, pos_evidence: null })).not.toThrow();
    });
  });
});
