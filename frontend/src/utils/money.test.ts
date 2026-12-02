import { describe, expect, it } from 'vitest';
import { COP_MONEY_RULE, formatCOP, formatCOPGrouped, parseCOPInput, rawCOPFromInput } from './money';
import { CASH_CONFIRMED } from '@/types';
import { classifyDifference, differenceLabel, differenceTone, sumNegativeDifferences, cashierOutcomeLabel, collectedCents, confirmedDifferenceCents } from './difference';

describe('regla única COP', () => {
  it('documenta pesos enteros sin decimales en UI', () => {
    expect(COP_MONEY_RULE).toMatch(/Pesos enteros/);
  });
});

describe('formatCOP', () => {
  it('formatea centavos a pesos colombianos', () => {
    expect(formatCOP(42000)).toMatch(/420/);
    expect(formatCOP(181000000)).toContain('1.810.000');
    expect(formatCOP(181000000)).not.toMatch(/,/);
    expect(formatCOP(null)).toBe('—');
  });
});

describe('parseCOPInput', () => {
  it('trata el punto solo como miles / ignora no-dígitos (regla única)', () => {
    expect(parseCOPInput('150000')).toBe(150000);
    expect(parseCOPInput('150.000')).toBe(150000);
    expect(parseCOPInput('$ 1.500.000')).toBe(1500000);
    // Antes 150.5; ahora dígitos → 15050 (sin decimales en COP UI)
    expect(parseCOPInput('150.50')).toBe(15050);
    expect(parseCOPInput('-5000')).toBeNull();
    expect(parseCOPInput('-5.000', { allowNegative: true })).toBe(-5000);
  });
});

describe('rawCOPFromInput', () => {
  it('deja solo dígitos y formatea miles', () => {
    expect(rawCOPFromInput('$ 150.000')).toBe('150000');
    expect(formatCOPGrouped('150000')).toBe('150.000');
    expect(formatCOPGrouped(rawCOPFromInput('-90000', true))).toBe('-90.000');
  });
});

describe('classifyDifference', () => {
  it('distingue faltante, sobrante y exacto', () => {
    expect(classifyDifference(-1000)).toBe('faltante');
    expect(classifyDifference(2500)).toBe('sobrante');
    expect(classifyDifference(0)).toBe('exacto');
    expect(classifyDifference(null)).toBe('pendiente');
  });
});

describe('differenceTone', () => {
  it('el recuadro queda gris en cero, verde si sobra y rojo si falta', () => {
    expect(differenceTone(0)).toBe('neutral');
    expect(differenceTone(null)).toBe('neutral');
    expect(differenceTone(2500)).toBe('positive');
    expect(differenceTone(-1000)).toBe('negative');
  });
});

describe('differenceLabel', () => {
  it('describe el resultado sin alterar el valor original', () => {
    expect(differenceLabel(-1000)).toContain('Faltante');
    expect(differenceLabel(0)).toContain('Exacto');
  });
});

describe('cashierOutcomeLabel', () => {
  it('describe el descuadre de cada cajero', () => {
    expect(cashierOutcomeLabel(-1000)).toContain('Descuadrada');
    expect(cashierOutcomeLabel(500)).toContain('de más');
    expect(cashierOutcomeLabel(0)).toBe('Cuadrada');
  });
});

describe('recaudo y diferencia confirmada', () => {
  it('el recaudo resta las transferencias que no entraron al banco', () => {
    expect(collectedCents({
      declared: 1_000_000_00,
      transfer_reviews: [
        { status: 'Rechazada', amountCents: 500_000_00 },
        { status: 'Confirmada en banco', amountCents: 200_000_00 },
      ],
    })).toBe(500_000_00);
  });

  it('la diferencia confirmada usa el descuento real, no solo venta vs reporte', () => {
    expect(confirmedDifferenceCents({
      status: CASH_CONFIRMED,
      difference: -200_000_00,
      discount_cents: 700_000_00,
    })).toBe(-700_000_00);
    expect(sumNegativeDifferences([-200_000_00])).toBe(-200_000_00);
    expect(sumNegativeDifferences([-700_000_00])).toBe(-700_000_00);
    expect(confirmedDifferenceCents({
      status: CASH_CONFIRMED,
      difference: 50_000_00,
      discount_cents: 0,
    })).toBe(50_000_00);
  });

  it('la transferencia rechazada a cargo del cajero queda como faltante', () => {
    expect(confirmedDifferenceCents({
      status: CASH_CONFIRMED,
      difference: 20_000_00,
      discount_cents: 50_000_00,
      transfer_reviews: [{ status: 'Rechazada', chargeTo: 'cashier', amountCents: 50_000_00 }],
    })).toBe(-50_000_00);
  });
});
