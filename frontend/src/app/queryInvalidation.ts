import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';

/** Invalidación explícita por claves tocadas (evita refetch de árboles enteros no relacionados). */
export async function invalidateKeys(queryClient: QueryClient, keys: QueryKey[]): Promise<void> {
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export function cashMutationKeys(cashId?: string): QueryKey[] {
  const keys: QueryKey[] = [queryKeys.cash];
  if (cashId) keys.push(queryKeys.cashDetail(cashId));
  return keys;
}

export function lossMutationKeys(lossId?: string): QueryKey[] {
  const keys: QueryKey[] = [queryKeys.losses];
  if (lossId) keys.push(queryKeys.lossDetail(lossId));
  return keys;
}

export function expenseMutationKeys(): QueryKey[] {
  return [queryKeys.expenses];
}

export function correctionMutationKeys(cashId: string): QueryKey[] {
  return [...cashMutationKeys(cashId), queryKeys.notifications];
}
