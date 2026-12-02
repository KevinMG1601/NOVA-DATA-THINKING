import { describe, expect, it } from 'vitest';
import { salesPeriod } from '@/features/ventas/SedeSalesPanel';

describe('período de ventas del dashboard', () => {
  it('usa las fechas del filtro cuando vienen', () => {
    expect(salesPeriod('2026-11-01', '2026-11-30', '2026-12-01')).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
  });

  it('si faltan fechas, usa el mes calendario del día de referencia', () => {
    expect(salesPeriod(undefined, undefined, '2026-12-01')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });
});
