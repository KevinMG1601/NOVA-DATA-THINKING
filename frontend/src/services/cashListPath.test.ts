import { describe, expect, it } from 'vitest';
import { cashListPath } from '@/services/cashClosingService';

describe('la lista de cuadres pide el rango al servidor', () => {
  it('arma la consulta del mes anterior', () => {
    expect(cashListPath({ from: '2026-10-01', to: '2026-10-31' })).toBe('/api/cash?from=2026-10-01&to=2026-10-31');
  });

  it('sin fechas deja la ruta como está', () => {
    expect(cashListPath()).toBe('/api/cash');
    expect(cashListPath({ from: '', to: '' })).toBe('/api/cash');
  });
});
