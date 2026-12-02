import { describe, expect, it } from 'vitest';

import { resumen, ultimaVenta } from '../src/modules/epico/epico.math.js';
import { _internals, type EpicoRow } from '../src/modules/epico/epico.client.js';

function timed(totalPesos: number, fechaTxt: string): EpicoRow {
  const [datePart, timePart] = fechaTxt.split(' ');
  const [day, month, year] = (datePart ?? '').split('/').map(Number);
  const [hour, minute, second] = (timePart ?? '').split(':').map(Number);
  return {
    ...row(totalPesos, ''),
    fecha: new Date(year ?? 0, (month ?? 1) - 1, day ?? 1, hour ?? 0, minute ?? 0, second ?? 0),
    fechaTxt,
  };
}

function row(totalPesos: number, paymentRaw: string): EpicoRow {
  return {
    saleId: 'x',
    fecha: new Date('2026-11-23T12:00:00'),
    fechaTxt: '23/11/2026 12:00:00',
    cliente: 'Consumidor Final',
    totalPesos,
    paymentRaw,
    empleado: 'Cajero',
    consecutivo: '',
    mesa: '',
    factura: '',
    cufe: '',
  };
}

describe('resumen de ventas Epico', () => {
  it('desglosa por método y convierte a centavos (×100)', () => {
    const r = resumen([
      row(94000, 'Efectivo 94000.00'),
      row(100000, 'Tarjeta Manual 100000.00'),
    ]);
    expect(r.count).toBe(2);
    expect(r.efectivo_cents).toBe(9_400_000);
    expect(r.datafono_cents).toBe(10_000_000);
    expect(r.total_cents).toBe(19_400_000);
  });

  it('reparte un pago dividido entre métodos', () => {
    const r = resumen([row(100000, 'Efectivo 50000.00 Transferencia 50000.00')]);
    expect(r.efectivo_cents).toBe(5_000_000);
    expect(r.transferencia_cents).toBe(5_000_000);
    expect(r.otros_cents).toBe(0);
  });

  it('lee el total de Epico sin pegar los centavos al entero', () => {
    expect(_internals.pesosFromText('150000.00')).toBe(150_000);
    expect(_internals.pesosFromText('15.000.000,00')).toBe(15_000_000);
    expect(_internals.pesosFromText('94.000')).toBe(94_000);
    const r = resumen([row(_internals.pesosFromText('150000.00'), 'Efectivo 150000.00')]);
    expect(r.total_cents).toBe(15_000_000);
    expect(r.efectivo_cents).toBe(15_000_000);
  });

  it('toma la venta más reciente del día', () => {
    const last = ultimaVenta([
      timed(80_000, '24/11/2026 14:10:00'),
      timed(150_000, '24/11/2026 14:32:08'),
    ]);
    expect(last).toEqual({ total_cents: 15_000_000, at: '14:32' });
  });

  it('manda a "otros" cuando no hay método legible', () => {
    const r = resumen([row(50000, '')]);
    expect(r.otros_cents).toBe(5_000_000);
    expect(r.total_cents).toBe(5_000_000);
  });
});
