import { describe, expect, it } from 'vitest';
import { AppError } from '../src/shared/errors.js';
import { computeDeclared, copTextToCents, denominationTotalCents, money } from '../src/shared/money.js';

describe('cálculos de dinero', () => {
  it('convierte pesos con coma a centavos', () => {
    expect(money('15,25')).toBe(1525);
  });

  it('rechaza separadores ambiguos', () => {
    expect(() => money('1.500,25')).toThrow(AppError);
  });

  it('lee pesos de un archivo con separador de miles', () => {
    expect(copTextToCents('150,000')).toBe(15_000_000);
    expect(copTextToCents('150.000')).toBe(15_000_000);
    expect(copTextToCents('150000')).toBe(15_000_000);
    expect(copTextToCents('1.250.000')).toBe(125_000_000);
    expect(copTextToCents('$ 150.000')).toBe(15_000_000);
  });

  it('rechaza ventas ambiguas del archivo', () => {
    for (const value of ['150,5', '150.50', '1.500,25', '1,500.000', '15.00.000', '1.50', '', 'abc']) {
      expect(copTextToCents(value), value).toBeNull();
    }
  });

  it('suma el recaudo en el servidor', () => {
    expect(computeDeclared(25000, 10000, 5000, 2000, 0)).toBe(42000);
  });

  it('recalcula el conteo de denominaciones', () => {
    expect(denominationTotalCents({ '50000': 2, '500': 3 })).toBe(10_150_000);
  });
});
