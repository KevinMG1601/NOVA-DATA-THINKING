import { describe, expect, it } from 'vitest';
import { parseEmployeeCsv } from '../src/modules/catalog/employee-import.js';

const branches = [
  { id: 'principal', name: 'Principal' },
  { id: 'vipasa', name: 'VIPASA' },
];

describe('parseEmployeeCsv', () => {
  it('lee nombre, cédula, contrato y sede', () => {
    const csv = [
      'nombre,cc,contrato_siigo,sede',
      'Ana Martínez,1030123456,CT-1001,Principal',
      'Juan López,1.030.654.321,CT-1002,vipasa',
    ].join('\n');
    const parsed = parseEmployeeCsv(csv, branches);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toMatchObject({
      name: 'Ana Martínez',
      document: '1030123456',
      siigoContract: 'CT-1001',
      branchId: 'principal',
    });
    expect(parsed.rows[1]?.document).toBe('1030654321');
    expect(parsed.rows[1]?.branchId).toBe('vipasa');
  });

  it('acepta punto y coma y reporta filas inválidas', () => {
    const csv = [
      'Nombre;Cédula;Contrato;Sede',
      'María;1122334455;CT-9;Sede que no existe',
      'Pedro;9988776655;CT-8;Principal',
    ].join('\n');
    const parsed = parseEmployeeCsv(csv, branches);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.errors[0]?.message).toContain('No existe la sede');
  });
});
