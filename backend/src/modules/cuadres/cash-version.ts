import type { Prisma } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import { ensure } from '../../shared/errors.js';

export function readVersion(data: Record<string, unknown>): number | null {
  if (data.version == null || data.version === '') return null;
  const value = Number(data.version);
  ensure(Number.isInteger(value) && value >= 1, 'Versión inválida.');
  return value;
}

/** Rechaza la escritura si el cliente mandó una versión distinta a la guardada. */
export function assertCashVersion(current: number, data: Record<string, unknown>): void {
  const expected = readVersion(data);
  ensure(expected == null || expected === current, 'El cuadre cambió. Recarga e inténtalo de nuevo.', 409, 'VERSION_CONFLICT');
}

export async function updateCashVersioned(
  db: DbClient,
  id: string,
  expected: number | null,
  data: Prisma.CashClosingUncheckedUpdateManyInput,
) {
  const result = await db.cashClosing.updateMany({
    where: expected == null ? { id } : { id, version: expected },
    data: { ...data, version: { increment: 1 } },
  });
  ensure(
    result.count === 1,
    expected == null ? 'No se pudo guardar el cuadre.' : 'El cuadre cambió. Recarga e inténtalo de nuevo.',
    409,
    'VERSION_CONFLICT',
  );
  const row = await db.cashClosing.findUnique({ where: { id } });
  ensure(row, 'Registro no encontrado.', 404);
  return row;
}
