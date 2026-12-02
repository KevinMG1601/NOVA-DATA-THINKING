import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { queryKeys } from './queryClient';
import { cashMutationKeys, correctionMutationKeys, expenseMutationKeys, invalidateKeys, lossMutationKeys } from './queryInvalidation';

describe('queryInvalidation keys específicas', () => {
  it('cash sin id solo invalida la lista', () => {
    expect(cashMutationKeys()).toEqual([queryKeys.cash]);
  });

  it('cash con id invalida lista + detalle', () => {
    expect(cashMutationKeys('abc')).toEqual([queryKeys.cash, queryKeys.cashDetail('abc')]);
  });

  it('corrección incluye notificaciones', () => {
    expect(correctionMutationKeys('c1')).toEqual([
      queryKeys.cash,
      queryKeys.cashDetail('c1'),
      queryKeys.notifications,
    ]);
  });

  it('losses y expenses son acotados', () => {
    expect(lossMutationKeys()).toEqual([queryKeys.losses]);
    expect(lossMutationKeys('l1')).toEqual([queryKeys.losses, queryKeys.lossDetail('l1')]);
    expect(expenseMutationKeys()).toEqual([queryKeys.expenses]);
  });

  it('invalida cada clave por separado', async () => {
    const client = new QueryClient();
    const spy = vi.spyOn(client, 'invalidateQueries').mockResolvedValue();
    await invalidateKeys(client, [queryKeys.cash, queryKeys.cashDetail('abc'), queryKeys.notifications]);
    expect(spy).toHaveBeenCalledTimes(3);
    expect(spy).toHaveBeenNthCalledWith(1, { queryKey: queryKeys.cash });
    expect(spy).toHaveBeenNthCalledWith(2, { queryKey: queryKeys.cashDetail('abc') });
    expect(spy).toHaveBeenNthCalledWith(3, { queryKey: queryKeys.notifications });
  });
});
