import { describe, expect, it } from 'vitest';
import { arqueoReconcileTimes, defaultReconcileTimes, franjaLabel, reconcileInterval } from './epicoReconcileRange';

describe('franja por defecto de la conciliación', () => {
  it('abre a las 8:00 y cierra a las 2:00', () => {
    expect(defaultReconcileTimes()).toEqual({ from: '08:00', to: '02:00' });
  });

  it('el cierre de las 2:00 cae al día siguiente', () => {
    expect(reconcileInterval('2026-11-23', '08:00', '02:00')).toEqual({
      from: '2026-11-23T08:00:00',
      to: '2026-11-24T02:00:00',
    });
  });

  it('una hora final posterior se queda en el mismo día', () => {
    expect(reconcileInterval('2026-11-23', '08:00', '17:00')).toEqual({
      from: '2026-11-23T08:00:00',
      to: '2026-11-23T17:00:00',
    });
  });

  it('cruza el fin de mes', () => {
    expect(reconcileInterval('2026-11-30', '08:00', '02:00').to).toBe('2026-12-01T02:00:00');
  });

  it('nombra el día siguiente cuando las fechas cambian', () => {
    expect(franjaLabel('2026-11-23T08:00:00', '2026-11-24T02:00:00')).toBe('08:00–02:00 del día siguiente');
    expect(franjaLabel('2026-11-23T08:00:00', '2026-11-23T17:00:00')).toBe('08:00–17:00');
  });

  it('el segundo arqueo no vuelve a tomar la cuenta exacta del cierre del primero', () => {
    expect(reconcileInterval('2026-11-23', '17:00', '02:00', true)).toEqual({
      from: '2026-11-23T17:00:01',
      to: '2026-11-24T02:00:00',
    });
  });

  it('el arqueo 1 va de las 08:00 a su hora final y el cierre hasta las 02:00', () => {
    expect(arqueoReconcileTimes(0, ['17:49', '14:41'])).toEqual({ from: '08:00', to: '17:49' });
    expect(arqueoReconcileTimes(1, ['17:49', '14:41'])).toEqual({ from: '17:49', to: '02:00' });
    expect(arqueoReconcileTimes(0, ['7:05'])).toEqual({ from: '08:00', to: '07:05' });
  });
});
