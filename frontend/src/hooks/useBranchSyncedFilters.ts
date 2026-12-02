import { useEffect, useState } from 'react';
import { emptyFilters, type ListFilters } from '@/components/FilterBar';
import { useAuth } from '@/context/AuthContext';

function readStoredFilters(storageKey: string): Partial<ListFilters> | null {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ListFilters>;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function useBranchSyncedFilters(initial?: Partial<ListFilters>, storageKey?: string, syncBranch = true) {
  const { activeBranchId, setActiveBranchId } = useAuth();
  const [filters, setFilters] = useState<ListFilters>(() => {
    const stored = storageKey ? readStoredFilters(storageKey) : null;
    const branch = syncBranch ? (stored?.branch ?? activeBranchId) : (stored?.branch ?? initial?.branch ?? '');
    return { ...emptyFilters, ...initial, ...stored, branch };
  });

  useEffect(() => {
    if (!storageKey) return;
    sessionStorage.setItem(storageKey, JSON.stringify(filters));
  }, [filters, storageKey]);

  useEffect(() => {
    if (!syncBranch) return;
    setFilters((current) => (current.branch === activeBranchId ? current : { ...current, branch: activeBranchId }));
  }, [activeBranchId, syncBranch]);

  function onChange(next: ListFilters) {
    setFilters(next);
    if (syncBranch && next.branch !== activeBranchId) setActiveBranchId(next.branch);
  }

  return [filters, onChange] as const;
}
