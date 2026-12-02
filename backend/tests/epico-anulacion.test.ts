import { describe, expect, it } from 'vitest';
import { resumen, esAnulada } from '../src/modules/epico/epico.math.js';
import type { EpicoRow } from '../src/modules/epico/epico.client.js';

function venta(totalPesos: number, paymentRaw: string, consecutivo = 'Electronica 1'): EpicoRow {
  return {
    saleId: 'x',
    fecha: new Date('2026-11-24T14:00:00'),
    fechaTxt: '24/11/2026 14:00:00',
    cliente: 'Consumidor Final',
    totalPesos,
    paymentRaw,
    empleado: 'Laura',
    consecutivo,
    mesa: '',
    factura: '',
    cufe: '',
  };
}

describe('anulaciones y notas crédito', () => {
  it('detecta anuladas, notas crédito y montos negativos', () => {
    expect(esAnulada(venta(182000, 'Tarjeta Manual 182000.00', 'Electronica 1 ANULADA'))).toBe(true);
    expect(esAnulada(venta(182000, 'x', 'Nota Credito 1'))).toBe(true);
    expect(esAnulada(venta(-182000, 'Tarjeta Manual -182000.00', 'Nota Credito 1'))).toBe(true);
    expect(esAnulada(venta(182000, 'Tarjeta Manual 182000.00', 'Electronica 1'))).toBe(false);
  });

  it('el total y el datáfono excluyen la factura anulada y su nota crédito', () => {
    // Caso real 24-nov: 2 ventas válidas (+182 c/u), 1 anulada (+182) y su NCN (-182).
    const r = resumen([
      venta(182000, 'Tarjeta Manual 182000.00', 'Electronica 1'),
      venta(182000, 'Tarjeta Manual 182000.00', 'Electronica 1'),
      venta(182000, 'Tarjeta Manual 182000.00', 'Electronica 1 ANULADA'),
      venta(-182000, 'Tarjeta Manual -182000.00', 'Nota Credito 1'),
    ]);
    expect(r.count).toBe(2);
    expect(r.datafono_cents).toBe(36_400_000); // $364.000 (solo las 2 válidas)
    expect(r.total_cents).toBe(36_400_000);
  });
});
