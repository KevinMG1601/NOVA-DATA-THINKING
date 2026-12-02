import { describe, expect, it } from 'vitest';
import { sumEpicoRangeCents } from '@/features/ventas/epicoTotals';
import type { EpicoRangoPunto } from '@/services/epicoService';

function punto(partial: Partial<EpicoRangoPunto> & Pick<EpicoRangoPunto, 'branch' | 'ok'>): EpicoRangoPunto {
  return {
    sede: partial.sede ?? partial.branch,
    dias: partial.dias ?? [],
    ...partial,
  };
}

describe('suma de ventas Epico del rango', () => {
  it('suma solo sedes ok y días con monto', () => {
    const total = sumEpicoRangeCents([
      punto({
        branch: 'norte',
        ok: true,
        dias: [
          { fecha: '2026-12-01', total_cents: 1000, count: 1, efectivo_cents: 0, datafono_cents: 0, transferencia_cents: 0, otros_cents: 0 },
          { fecha: '2026-12-02', total_cents: 500, count: 1, efectivo_cents: 0, datafono_cents: 0, transferencia_cents: 0, otros_cents: 0 },
        ],
      }),
      punto({
        branch: 'sur',
        ok: false,
        error: 'Sin conexión',
        dias: [
          { fecha: '2026-12-01', total_cents: null, count: null, efectivo_cents: null, datafono_cents: null, transferencia_cents: null, otros_cents: null },
        ],
      }),
      punto({
        branch: 'centro',
        ok: true,
        dias: [
          { fecha: '2026-12-01', total_cents: null, count: null, efectivo_cents: null, datafono_cents: null, transferencia_cents: null, otros_cents: null },
          { fecha: '2026-12-02', total_cents: 250, count: 1, efectivo_cents: 0, datafono_cents: 0, transferencia_cents: 0, otros_cents: 0 },
        ],
      }),
    ]);
    expect(total).toBe(1750);
  });

  it('sin puntos da 0', () => {
    expect(sumEpicoRangeCents([])).toBe(0);
  });
});
