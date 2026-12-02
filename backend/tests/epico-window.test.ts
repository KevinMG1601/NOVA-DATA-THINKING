import { describe, expect, it } from 'vitest';
import { epicoWindow } from '../src/modules/epico/epico-window.js';

const base = { date: '2026-11-23', openingTime: '08:00', nightCloseTime: '02:00' };

describe('ventana horaria de Epico por arqueo', () => {
  it('arqueo único de todo el día: 08:00 → 02:00 del día siguiente', () => {
    expect(epicoWindow({ ...base, allDay: true, sequence: 1 })).toEqual({
      from: '2026-11-23T08:00:00',
      to: '2026-11-24T02:00:00',
    });
  });

  it('primer arqueo: apertura → hora declarada de cierre', () => {
    expect(epicoWindow({ ...base, allDay: false, sequence: 1, declaredClose: '17:00' })).toEqual({
      from: '2026-11-23T08:00:00',
      to: '2026-11-23T17:00:00',
    });
  });

  it('primer arqueo sin hora declarada falla', () => {
    expect(() => epicoWindow({ ...base, allDay: false, sequence: 1 })).toThrow();
  });

  it('cierre de caja: hora final del arqueo 1 → 02:00 del día siguiente', () => {
    expect(epicoWindow({ ...base, allDay: false, sequence: 2, prevClose: '17:00', declaredClose: '23:00' })).toEqual({
      from: '2026-11-23T17:00:01',
      to: '2026-11-24T02:00:00',
    });
  });

  it('el cierre no usa la hora de envío como fin', () => {
    expect(epicoWindow({ ...base, allDay: false, sequence: 2, prevClose: '17:00', sendTime: '23:30' })).toEqual({
      from: '2026-11-23T17:00:01',
      to: '2026-11-24T02:00:00',
    });
  });

  it('si el arqueo 1 terminó pasada la medianoche, el cierre empieza ese día', () => {
    expect(epicoWindow({ ...base, allDay: false, sequence: 2, prevClose: '01:00', declaredClose: '01:30' })).toEqual({
      from: '2026-11-24T01:00:01',
      to: '2026-11-24T02:00:00',
    });
  });

  it('el cierre termina a las 02:00 aunque la sede tenga otra hora nocturna', () => {
    expect(epicoWindow({ date: '2026-11-23', openingTime: '09:00', nightCloseTime: '03:00', allDay: false, sequence: 2, prevClose: '18:00' })).toEqual({
      from: '2026-11-23T18:00:01',
      to: '2026-11-24T02:00:00',
    });
  });

  it('respeta horas configuradas por sede', () => {
    expect(epicoWindow({ date: '2026-11-23', openingTime: '09:00', nightCloseTime: '03:00', allDay: true, sequence: 1 })).toEqual({
      from: '2026-11-23T09:00:00',
      to: '2026-11-24T03:00:00',
    });
  });
});
