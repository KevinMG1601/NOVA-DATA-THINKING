import { describe, expect, it } from 'vitest';
import { businessDayBogota, nowTimeBogota, snapCashBusinessDate } from '../src/shared/dates.js';

describe('día de operación del cuadre', () => {
  const madrugada = new Date('2026-11-24T05:30:00.000Z');
  const seis = new Date('2026-11-24T11:00:00.000Z');

  it('a las 12:30 a. m. deja el día anterior y a las 6:00 a. m. pasa al día de hoy', () => {
    expect(businessDayBogota(madrugada)).toBe('2026-11-23');
    expect(businessDayBogota(seis)).toBe('2026-11-24');
  });

  it('si el envío trae el día de calendario en la madrugada, lo devuelve al día anterior', () => {
    expect(snapCashBusinessDate('2026-11-24', madrugada)).toBe('2026-11-23');
    expect(snapCashBusinessDate('2026-11-23', madrugada)).toBe('2026-11-23');
    expect(snapCashBusinessDate('2026-11-24', seis)).toBe('2026-11-24');
    expect(snapCashBusinessDate('2026-09-25', madrugada)).toBe('2026-09-25');
  });

  it('la hora de Bogotá del segundo arqueo sale con horas y minutos', () => {
    expect(nowTimeBogota(new Date('2026-11-24T05:30:00.000Z'))).toBe('00:30');
    expect(nowTimeBogota(new Date('2026-11-24T18:07:00.000Z'))).toBe('13:07');
  });
});
