import { describe, expect, it } from 'vitest';
import { placeMovement, rankSedes, tookFirstPlace, type RankInput } from './sedeRanking';

function point(partial: Partial<RankInput> & Pick<RankInput, 'branch' | 'sede' | 'totalCents'>): RankInput {
  return { ok: true, count: 1, ultimaCents: null, ultimaAt: null, ...partial };
}

describe('ranking de sedes', () => {
  it('ordena de mayor a menor y deja fuera a la que no responde', () => {
    const ranked = rankSedes([
      point({ branch: 'sur', sede: 'Sede Sur', totalCents: 538_000_00 }),
      point({ branch: 'norte', sede: 'Sede Norte', totalCents: 850_000_00, count: 34 }),
      point({ branch: 'centro', sede: 'Sede Centro', ok: false, totalCents: 0, error: 'Sin conexión' }),
    ]);
    expect(ranked.map((row) => row.branch)).toEqual(['norte', 'sur', 'centro']);
    expect(ranked[0]).toMatchObject({ place: 1, share: 850_000_00 / (850_000_00 + 538_000_00) });
    expect(ranked[2]).toMatchObject({ place: null, share: null });
  });

  it('dice si subió, bajó o no se movió', () => {
    expect(placeMovement(2, 1)).toBe('1 puesto');
    expect(placeMovement(4, 1)).toBe('3 puestos');
    expect(placeMovement(1, 2)).toBe('Bajó 1 puesto');
    expect(placeMovement(1, 1)).toBe('Sin cambio');
    expect(placeMovement(undefined, 1)).toBe('Sin cambio');
  });

  it('avisa cuando otra sede toma el primer lugar', () => {
    expect(tookFirstPlace('centro', 'norte')).toBe(true);
    expect(tookFirstPlace('norte', 'norte')).toBe(false);
    expect(tookFirstPlace(null, 'norte')).toBe(false);
  });
});
