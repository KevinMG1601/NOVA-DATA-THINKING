import { describe, expect, it } from 'vitest';
import {
  correctionDisplayFields,
  correctionHasEvidenceFields,
  correctionIncludes,
  correctionRoleLabel,
  correctionRouteLabel,
  correctionViewStatus,
  currentCorrectionValue,
  fieldLabel,
  formatCorrectionRaw,
  formatCorrectionValue,
  formatDenominations,
  isCorrectionAnswered,
  selectableCorrectionFields,
  splitCorrectionFields,
  suggestOwner,
} from './correctionFields';

describe('campos de corrección', () => {
  it('una selección mixta crea dos grupos independientes', () => {
    const split = splitCorrectionFields(['cash', 'card', 'sales', 'review_notes']);
    expect(split.cashier).toEqual(['cash', 'card']);
    expect(split.admin).toEqual(['sales', 'review_notes']);
    expect(suggestOwner(['cash', 'sales'])).toBe('mixed');
    expect(suggestOwner(['cash', 'card'])).toBe('cashier');
    expect(suggestOwner(['sales'])).toBe('admin');
  });

  it('el cajero solo ve efectivo, datáfono, transferencias, gastos y tirilla', () => {
    expect(selectableCorrectionFields('cashier').map((field) => field.id)).toEqual([
      'cash',
      'card',
      'transfer',
      'expenses',
      'pos_evidence',
    ]);
    expect(selectableCorrectionFields('admin').map((field) => field.id)).toEqual([
      'sales',
      'sales_evidence',
    ]);
    expect(correctionIncludes(['card'], 'card_evidence')).toBe(true);
    expect(correctionIncludes(['card_evidence'], 'card')).toBe(true);
    expect(correctionIncludes(['cash'], 'denominations')).toBe(true);
  });

  it('formatea montos de corrección como pesos colombianos', () => {
    expect(formatCorrectionValue('cash', '50000000')).toContain('500.000');
    expect(formatCorrectionValue('cash', '50000000')).toMatch(/\$/);
    expect(formatCorrectionValue('card', JSON.stringify(20000000))).toContain('200.000');
    expect(formatCorrectionValue('notes', '"turno cerrado"')).toBe('turno cerrado');
  });

  it('explica quién pidió la corrección y formatea el cambio de valor', () => {
    expect(correctionRouteLabel('treasury', 'cashier')).toBe('Tesorería a cajero');
    expect(correctionRouteLabel('treasury', 'cashier', { to: 'Rey' })).toBe('Tesorería a Rey');
    expect(correctionRouteLabel('admin', 'cashier', { from: 'Camila Torres', to: 'Laura Gómez' })).toBe('Camila Torres a Laura Gómez');
    expect(formatCorrectionRaw('cash', 50000000)).toContain('500.000');
    expect(formatCorrectionRaw('transfer_evidence', ['a', 'b'])).toBe('2 archivos');
    expect(formatDenominations({ '50000': 2, '1000': 3 })).toContain('2 billetes de');
    expect(formatDenominations({ '50000': 2, '1000': 3 })).toContain('3 monedas de');
    expect(formatCorrectionRaw('denominations', { '20000': 1 })).toContain('1 billete de');
  });

  it('en pantalla solo hay pendiente o resuelta', () => {
    expect(correctionViewStatus('Abierta')).toBe('Pendiente');
    expect(correctionViewStatus('Leída')).toBe('Pendiente');
    expect(correctionViewStatus('Respondida')).toBe('Pendiente');
    expect(correctionViewStatus('Resuelta')).toBe('Resuelta');
    expect(isCorrectionAnswered({ status: 'Respondida' })).toBe(true);
    expect(isCorrectionAnswered({ status: 'Abierta' })).toBe(false);
    expect(isCorrectionAnswered({ status: 'Abierta', responded_at: '2026-09-12T00:00:00.000Z' })).toBe(true);
    expect(isCorrectionAnswered({ status: 'Cancelada' })).toBe(true);
  });

  it('ignora campos desconocidos y etiqueta el resto', () => {
    expect(suggestOwner([])).toBeNull();
    expect(suggestOwner(['no-existe'])).toBeNull();
    expect(splitCorrectionFields(['cash', 'no-existe']).cashier).toEqual(['cash']);
    expect(fieldLabel('sales')).toBe('Venta del POS');
    expect(fieldLabel('otro')).toBe('otro');
    expect(correctionRoleLabel('tesoreria')).toBe('Tesorería');
    expect(correctionRoleLabel('superadmin')).toBe('Administrador');
    expect(correctionHasEvidenceFields(['cash'])).toBe(false);
    expect(correctionHasEvidenceFields(['pos_evidence'])).toBe(true);
    expect(correctionIncludes(['notes'], 'cash')).toBe(false);
  });

  it('muestra el valor actual del cuadre y los campos extra del historial', () => {
    const cash = {
      cash: 100,
      card: 200,
      transfer: 300,
      expenses: 40,
      sales: null,
      notes: 'ok',
      review_notes: null,
      denominations: { '50000': 1 },
      card_evidence: ['a'],
      transfer_evidence: null,
      pos_evidence: 'tirilla.jpg',
      pos_evidence_extra: ['extra.jpg'],
      sales_evidence: null,
    };
    expect(currentCorrectionValue(cash, 'sales')).toBeNull();
    expect(currentCorrectionValue(cash, 'transfer_evidence')).toEqual([]);
    expect(currentCorrectionValue(cash, 'pos_evidence')).toEqual(['tirilla.jpg', 'extra.jpg']);
    expect(currentCorrectionValue(cash, 'review_notes')).toBe('');
    expect(correctionDisplayFields(['cash'], { notes: 'antes', desconocido: 1 })).toEqual(['cash', 'notes']);
  });

  it('formatea conteos vacíos, JSON de denominaciones y montos inválidos', () => {
    expect(formatDenominations('{"20000":1}')).toContain('1 billete de');
    expect(formatDenominations('no-json')).toBe('no-json');
    expect(formatDenominations(null)).toBe('Sin conteo');
    expect(formatDenominations({})).toBe('Sin conteo');
    expect(formatCorrectionRaw('card_evidence', [])).toBe('Sin evidencia');
    expect(formatCorrectionRaw('sales_evidence', 'foto.jpg')).toBe('1 archivo');
    expect(formatCorrectionValue('cash', 'no-es-numero')).toBe('no-es-numero');
    expect(formatCorrectionValue('notes', '""')).toBe('—');
  });
});
