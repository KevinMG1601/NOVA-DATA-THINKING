import { describe, expect, it } from 'vitest';
import { expenseAttachNote } from './expenseAttach';

const names = {
  branch: (id: string) => (id === 'centro' ? 'Sede Centro' : id),
  cashier: (id: string) => (id === 'ana' ? 'Ana' : id),
};

const cuadre = {
  branch: 'sur',
  date: '2026-11-25',
  shift: 'Todo el día',
  cashierId: 'owner',
  closingDay: false,
};

const expense = {
  branch: 'sur',
  date: '2026-11-25',
  shift: 'Mañana',
  cashier: 'owner',
  cash_id: null,
};

describe('qué gasto se puede adjuntar al cuadre', () => {
  it('el de la misma sede, fecha y cajero sí entra', () => {
    expect(expenseAttachNote(expense, cuadre, names)).toBeNull();
  });

  it('el superadmin adjunta el gasto de otro cajero de la misma sede y fecha', () => {
    expect(expenseAttachNote({ ...expense, cashier: 'ana' }, { ...cuadre, anyCashier: true }, names)).toBeNull();
  });

  it('un cajero no adjunta el gasto de otra persona', () => {
    expect(expenseAttachNote({ ...expense, cashier: 'ana' }, cuadre, names))
      .toBe('Es de Ana y este cuadre es de owner.');
  });

  it('explica sede y fecha cuando no coinciden', () => {
    expect(expenseAttachNote({ ...expense, branch: 'centro', date: '2026-11-24' }, cuadre, names))
      .toBe('Está en Sede Centro y este cuadre es de sur. Es del 2026-11-24 y este cuadre es del 2026-11-25.');
  });

  it('pide el cajero antes de dejar marcarlo', () => {
    expect(expenseAttachNote(expense, { ...cuadre, cashierId: '' }, names))
      .toBe('Falta elegir el cajero de este cuadre.');
  });

  it('no ofrece uno que ya está en un cuadre', () => {
    expect(expenseAttachNote({ ...expense, cash_id: 'cuadre-1' }, cuadre, names)).toBe('Ya está en un cuadre. No se puede volver a adjuntar.');
  });

  it('rechaza la jornada de otro turno cuando el cuadre no es de todo el día', () => {
    expect(expenseAttachNote(expense, { ...cuadre, shift: 'Noche' }, names))
      .toBe('Es de la jornada Mañana y este cuadre es Noche.');
  });
});
