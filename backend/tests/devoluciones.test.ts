import { describe, expect, it } from 'vitest';
import { parseDevolucionesInput, parseDevolucionesStored, sumAfectan, ventaEfectiva } from '../src/modules/cuadres/devoluciones.js';

describe('devoluciones', () => {
  it('parsea las del cajero como neutras (affects=null) y en centavos', () => {
    const devs = parseDevolucionesInput([{ amount: '10000', reason: 'Plato frío' }, { amount: 0, reason: 'x' }]);
    expect(devs).toHaveLength(1);
    expect(devs[0]!.amount).toBe(1_000_000);
    expect(devs[0]!.affects).toBeNull();
    expect(devs[0]!.reason).toBe('Plato frío');
  });

  it('suma solo las que afectan', () => {
    const devs = parseDevolucionesStored([
      { id: 'a', amount: 1_000_000, reason: '', affects: true },
      { id: 'b', amount: 500_000, reason: '', affects: false },
      { id: 'c', amount: 300_000, reason: '', affects: null },
    ]);
    expect(sumAfectan(devs)).toBe(1_000_000);
  });

  it('venta efectiva resta las que afectan y nunca baja de 0', () => {
    const devs = parseDevolucionesStored([{ id: 'a', amount: 1_000_000, reason: '', affects: true }]);
    expect(ventaEfectiva(12_000_000, devs)).toBe(11_000_000);
    expect(ventaEfectiva(500_000, devs)).toBe(0);
    expect(ventaEfectiva(null, devs)).toBeNull();
  });
});
