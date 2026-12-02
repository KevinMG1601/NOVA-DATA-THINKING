import { describe, expect, it } from 'vitest';
import {
  cashCreateSchema,
  cashDraftSchema,
  cashReviewSchema,
  cashConfirmSchema,
  correctionsRequestSchema,
  correctionRespondSchema,
  adminCorrectSchema,
  overrideStatusSchema,
  evidenceUploadSchema,
  lossCreateSchema,
  lossReviewSchema,
  lossAuthorizeSchema,
  catalogSaveSchema,
  employeeImportSchema,
  productImportSchema,
  treasurySalesSchema,
} from '../src/modules/validation-schemas.js';

describe('H2: Zod validation schemas', () => {
  describe('cashCreateSchema', () => {
    it('accepts valid cash creation payload', () => {
      const valid = {
        branch: 'norte',
        date: '2024-01-15',
        shift: 'Mañana',
        cash: 150000,
        card: 80000,
        transfer: 25000,
        notes: 'Test cash',
        pos_evidence: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      };
      expect(() => cashCreateSchema.parse(valid)).not.toThrow();
    });

    it('rejects unknown fields in strict mode', () => {
      const invalid = {
        branch: 'norte',
        date: '2024-01-15',
        shift: 'Mañana',
        unknownField: 'hack',
      };
      expect(() => cashCreateSchema.parse(invalid)).toThrow();
    });

    it('rejects invalid date format', () => {
      const invalid = {
        branch: 'norte',
        date: '15-01-2024',
        shift: 'Mañana',
      };
      expect(() => cashCreateSchema.parse(invalid)).toThrow();
    });

    it('acepta 150 fotos de transferencia y 4 soportes de notas; Zod solo corta en el techo duro', () => {
      const photo = (n: number) => n.toString(16).padStart(32, 'a');
      const hundredFifty = Array.from({ length: 150 }, (_, index) => photo(index + 1));
      const fourNotes = Array.from({ length: 4 }, (_, index) => photo(index + 200));
      const valid = {
        branch: 'norte',
        date: '2024-01-15',
        shift: 'Mañana',
        pos_evidence: photo(0),
        transfer_evidence: hundredFifty,
        transfer_items: hundredFifty.map((id) => ({ id, amount: '1000', label: null })),
        notes_evidence: fourNotes,
      };
      expect(() => cashCreateSchema.parse(valid)).not.toThrow();
      expect(() => cashCreateSchema.parse({
        ...valid,
        transfer_evidence: Array.from({ length: 501 }, (_, index) => photo(index + 1)),
      })).toThrow();
      expect(() => cashCreateSchema.parse({
        ...valid,
        notes_evidence: Array.from({ length: 21 }, (_, index) => photo(index + 300)),
      })).toThrow();
    });

    it('rejects invalid shift value', () => {
      const invalid = {
        branch: 'norte',
        date: '2024-01-15',
        shift: 'InvalidShift',
      };
      expect(() => cashCreateSchema.parse(invalid)).toThrow();
    });

    it('accepts the live cashier submit payload', () => {
      const valid = {
        branch: 'limonar',
        date: '2026-09-25',
        shift: 'Todo el día',
        cash: 0,
        card: '150000',
        transfer: '80000',
        notes: '',
        evidence: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        card_evidence: [],
        pos_evidence: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        transfer_evidence: ['cccccccccccccccccccccccccccccccc'],
        transfer_items: [{ id: 'cccccccccccccccccccccccccccccccc', amount: '80000', label: null }],
        denominations: { '50000': 2 },
        draft_id: 'draft1',
      };
      expect(() => cashCreateSchema.parse(valid)).not.toThrow();
    });
  });

  describe('cashDraftSchema', () => {
    it('accepts valid draft payload', () => {
      const valid = {
        branch: 'sur',
        date: '2024-02-20',
        shift: 'Noche',
        denominations: { '50000': 2, '20000': 5 },
      };
      expect(() => cashDraftSchema.parse(valid)).not.toThrow();
    });
  });

  describe('cashReviewSchema', () => {
    it('accepts valid review payload', () => {
      const valid = {
        sales: 500000,
        notes: 'Revisión completa',
        version: 1,
      };
      expect(() => cashReviewSchema.parse(valid)).not.toThrow();
    });

    it('rejects unknown fields', () => {
      const invalid = {
        sales: 500000,
        malicious: 'data',
      };
      expect(() => cashReviewSchema.parse(invalid)).toThrow();
    });

    it('exige la versión del cuadre', () => {
      expect(() => cashReviewSchema.parse({ sales: 1, notes: 'ok' })).toThrow();
      expect(() => cashConfirmSchema.parse({ difference_action: 'confirm', notes: 'ok' })).toThrow();
      expect(() => treasurySalesSchema.parse({ treasury_sales: [] })).toThrow();
      expect(() => correctionsRequestSchema.parse({ reason: 'Valor incorrecto', fields: ['cash'], explanation: 'Revisa' })).toThrow();
      expect(() => correctionRespondSchema.parse({ response_comment: 'ok' })).toThrow();
      expect(() => adminCorrectSchema.parse({ reason: 'Ajuste', confirm: true, changes: [] })).toThrow();
    });

    it('accepts the live admin review payload with null evidence', () => {
      const valid = {
        sales_mode: 'total',
        sales: '1250000',
        notes: 'Revisión enviada a tesorería.',
        evidence: null,
        version: 8,
      };
      expect(() => cashReviewSchema.parse(valid)).not.toThrow();
    });
  });

  describe('cashConfirmSchema', () => {
    it('accepts valid confirm payload', () => {
      const valid = {
        difference_action: 'confirm',
        notes: 'Confirmado',
        version: 2,
      };
      expect(() => cashConfirmSchema.parse(valid)).not.toThrow();
    });

    it('accepts correct action with reason', () => {
      const valid = {
        difference_action: 'correct',
        real_difference: -5000,
        correction_reason: 'Error de conteo',
        version: 2,
      };
      expect(() => cashConfirmSchema.parse(valid)).not.toThrow();
    });

    it('accepts the live treasury payload with discount and null evidence', () => {
      const valid = {
        difference_action: 'confirm',
        discount: '0',
        notes: 'Confirmado por tesorería.',
        evidence: null,
        version: 12,
        treasury_sales: [{ name: 'Efectivo', cents: 0 }],
      };
      expect(() => cashConfirmSchema.parse(valid)).not.toThrow();
    });
  });

  describe('treasurySalesSchema', () => {
    it('accepts treasury sales update', () => {
      const valid = {
        treasury_sales: [{ category: 'Efectivo', amount: 100000 }],
        version: 3,
      };
      expect(() => treasurySalesSchema.parse(valid)).not.toThrow();
    });
  });

  describe('correctionsRequestSchema', () => {
    it('accepts the live request-correction payload', () => {
      const valid = {
        assignee_type: 'cashier',
        reason: 'Valor incorrecto',
        fields: ['cash', 'card'],
        explanation: 'El efectivo no coincide con el conteo.',
        due_at: '2026-09-26',
        version: 3,
      };
      expect(() => correctionsRequestSchema.parse(valid)).not.toThrow();
    });

    it('rejects empty fields array', () => {
      const invalid = {
        reason: 'Valor incorrecto',
        fields: [],
        explanation: 'Falta detalle',
      };
      expect(() => correctionsRequestSchema.parse(invalid)).toThrow();
    });

    it('rejects the old nested requests shape', () => {
      const invalid = {
        requests: [{
          assignee_id: 'user123',
          assignee_type: 'cashier',
          fields: ['cash'],
        }],
      };
      expect(() => correctionsRequestSchema.parse(invalid)).toThrow();
    });
  });

  describe('correctionRespondSchema', () => {
    it('accepts the live respond-correction payload', () => {
      const valid = {
        response_comment: 'Corregí el efectivo y adjunté evidencia.',
        denominations: { '50000': 2 },
        card: '150000',
        transfer: '80000',
        notes: 'Listo',
        card_evidence: ['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'],
        transfer_evidence: ['bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'],
        pos_evidence_extra: ['cccccccccccccccccccccccccccccccc'],
        version: 4,
      };
      expect(() => correctionRespondSchema.parse(valid)).not.toThrow();
    });

    it('rejects unknown fields', () => {
      const invalid = {
        response_comment: 'ok',
        hack: true,
      };
      expect(() => correctionRespondSchema.parse(invalid)).toThrow();
    });
  });

  describe('adminCorrectSchema', () => {
    it('accepts admin correction payload', () => {
      const valid = {
        fields: { sales: 450000 },
        notes: 'Ajuste administrativo',
        version: 4,
      };
      expect(() => adminCorrectSchema.parse(valid)).not.toThrow();
    });

    it('accepts the live admin-correct payload with changes', () => {
      const valid = {
        version: 9,
        reason: 'Ajuste de efectivo',
        confirm: true,
        changes: [{ field: 'cash', value: '150000' }],
      };
      expect(() => adminCorrectSchema.parse(valid)).not.toThrow();
    });
  });

  describe('overrideStatusSchema', () => {
    it('accepts valid override', () => {
      const valid = {
        status: 'Confirmado',
        reason: 'Corrección manual autorizada',
        confirm: true,
        version: 5,
      };
      expect(() => overrideStatusSchema.parse(valid)).not.toThrow();
    });

    it('rejects without confirm: true', () => {
      const invalid = {
        status: 'Cancelado',
        reason: 'Test',
        confirm: false,
      };
      expect(() => overrideStatusSchema.parse(invalid)).toThrow();
    });
  });

  describe('evidenceUploadSchema', () => {
    it('accepts valid image upload', () => {
      const valid = {
        branch: 'norte',
        mime: 'image/jpeg',
        data: 'base64encodeddata...',
      };
      expect(() => evidenceUploadSchema.parse(valid)).not.toThrow();
    });

    it('accepts valid PDF upload', () => {
      const valid = {
        branch: 'sur',
        mime: 'application/pdf',
        data: 'base64pdf...',
      };
      expect(() => evidenceUploadSchema.parse(valid)).not.toThrow();
    });

    it('rejects invalid mime type', () => {
      const invalid = {
        branch: 'norte',
        mime: 'application/javascript',
        data: 'malicious',
      };
      expect(() => evidenceUploadSchema.parse(invalid)).toThrow();
    });

    it('rejects unknown fields', () => {
      const invalid = {
        branch: 'norte',
        mime: 'image/png',
        data: 'ok',
        script: '<script>alert(1)</script>',
      };
      expect(() => evidenceUploadSchema.parse(invalid)).toThrow();
    });
  });

  describe('lossCreateSchema', () => {
    it('accepts valid loss report', () => {
      const valid = {
        branch: 'norte',
        date: '2024-03-10',
        product: 'prod123',
        unit: 'kg',
        quantity: 2.5,
        responsibles: ['emp1', 'emp2'],
        reason: 'Se dañó por mala manipulación',
      };
      expect(() => lossCreateSchema.parse(valid)).not.toThrow();
    });

    it('accepts custom product name', () => {
      const valid = {
        branch: 'sur',
        date: '2024-03-11',
        product_name: 'Producto nuevo',
        unit: 'unidad',
        quantity: 5,
        responsibles: ['emp1'],
        reason: 'Rotura',
      };
      expect(() => lossCreateSchema.parse(valid)).not.toThrow();
    });

    it('rejects too many responsibles', () => {
      const invalid = {
        branch: 'norte',
        date: '2024-03-10',
        unit: 'kg',
        quantity: 1,
        responsibles: Array(25).fill('emp'),
        reason: 'Test',
      };
      expect(() => lossCreateSchema.parse(invalid)).toThrow();
    });
  });

  describe('lossReviewSchema', () => {
    it('accepts approved review', () => {
      const valid = {
        status: 'Aprobada',
        responsibles: ['emp1'],
        notes: 'Aprobado con descuento',
      };
      expect(() => lossReviewSchema.parse(valid)).not.toThrow();
    });

    it('accepts rejected review', () => {
      const valid = {
        status: 'Rechazada',
        responsibles: ['emp1'],
        notes: 'No procede el reclamo',
      };
      expect(() => lossReviewSchema.parse(valid)).not.toThrow();
    });

    it('rejects invalid status', () => {
      const invalid = {
        status: 'Pendiente',
        responsibles: ['emp1'],
        notes: 'Test',
      };
      expect(() => lossReviewSchema.parse(invalid)).toThrow();
    });
  });

  describe('lossAuthorizeSchema', () => {
    it('accepts authorization', () => {
      const valid = {
        reference: 'AUTH-2024-001',
        evidence: 'ev123',
      };
      expect(() => lossAuthorizeSchema.parse(valid)).not.toThrow();
    });
  });

  describe('catalogSaveSchema', () => {
    it('accepts employee save', () => {
      const valid = {
        name: 'Juan Pérez',
        branch: 'norte',
        document: '12345678',
        job: 'Cajero',
      };
      expect(() => catalogSaveSchema.parse(valid)).not.toThrow();
    });

    it('accepts product save', () => {
      const valid = {
        name: 'Costilla de cerdo',
        price_unit: 25000,
        price_kg: 32000,
        active: true,
      };
      expect(() => catalogSaveSchema.parse(valid)).not.toThrow();
    });
  });

  describe('employeeImportSchema', () => {
    it('accepts CSV content', () => {
      const valid = {
        csv: 'nombre,cc,sede\nJuan,123456,Norte',
      };
      expect(() => employeeImportSchema.parse(valid)).not.toThrow();
    });

    it('rejects unknown fields', () => {
      const invalid = {
        csv: 'data',
        extra: 'field',
      };
      expect(() => employeeImportSchema.parse(invalid)).toThrow();
    });
  });

  describe('productImportSchema', () => {
    it('accepts CSV content', () => {
      const valid = {
        csv: 'nombre,precio_unidad,precio_kg\nPollo,15000,20000',
      };
      expect(() => productImportSchema.parse(valid)).not.toThrow();
    });
  });
});
