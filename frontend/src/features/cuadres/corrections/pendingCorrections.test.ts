import { describe, expect, it } from 'vitest';
import {
  correctionCardLines,
  correctionFieldSummary,
  correctionLead,
  seesPendingCorrections,
  type PendingCorrectionItem,
} from './pendingCorrections';

const item: PendingCorrectionItem = {
  id: 'req-1',
  cash_id: 'cash-9',
  branch: 'chapinero',
  date: '2026-09-19',
  shift: 'Noche',
  status: 'Abierta',
  fields: ['cash', 'expenses'],
  origin: 'admin',
  assignee_type: 'cashier',
};

describe('recuadro de correcciones', () => {
  it('solo lo ven quienes hacen o confirman cuadres', () => {
    expect(seesPendingCorrections('cajero')).toBe(true);
    expect(seesPendingCorrections('administrador')).toBe(true);
    expect(seesPendingCorrections('tesoreria')).toBe(true);
    expect(seesPendingCorrections('superadmin')).toBe(true);
    expect(seesPendingCorrections('gerencia')).toBe(false);
    expect(seesPendingCorrections('ingeniera')).toBe(false);
  });

  it('explica quién tiene la solicitud pendiente', () => {
    expect(correctionLead('cajero', 2)).toMatch(/administrador/i);
    expect(correctionLead('administrador', 1)).toMatch(/tesorería/i);
    expect(correctionLead('tesoreria', 1)).toMatch(/falta cerrar/i);
    expect(correctionLead('tesoreria', 2)).toMatch(/faltan por cerrar/i);
  });

  it('arma la fila del cuadre con sede, fecha y campos', () => {
    expect(correctionFieldSummary(['cash', 'expenses', 'transfer'])).toBe('Efectivo · Gastos');
    expect(correctionFieldSummary([])).toBe('Cuadre');
    const [line] = correctionCardLines([item], (id) => (id === 'chapinero' ? 'Chapinero' : id));
    expect(line).toMatchObject({
      to: '/app/cuadres/cash-9',
      title: 'Chapinero · 2026-09-19 · Noche',
      detail: 'Efectivo · Gastos',
      status: 'Abierta',
    });
  });

  it('no muestra filas si no hay solicitudes', () => {
    expect(correctionCardLines([], (id) => id)).toEqual([]);
  });
});
