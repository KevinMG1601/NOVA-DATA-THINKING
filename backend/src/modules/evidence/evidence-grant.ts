const TTL_MS = 30_000;

interface Grant {
  ids: Set<string>;
  at: number;
}

const grants = new Map<string, Grant>();

function key(userId: string, cashId: string): string {
  return `${userId}:${cashId}`;
}

export function readCashGrant(userId: string, cashId: string, accessId: string, now = Date.now()): boolean | null {
  const hit = grants.get(key(userId, cashId));
  if (!hit || now - hit.at > TTL_MS) return null;
  return hit.ids.has(accessId);
}

export function writeCashGrant(userId: string, cashId: string, ids: Iterable<string>, now = Date.now()): void {
  grants.set(key(userId, cashId), { ids: new Set(ids), at: now });
}

export function clearCashGrants(): void {
  grants.clear();
}
