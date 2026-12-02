import { LAST_ACTIVITY_KEY, SESSION_IDLE_MS } from '@/config/constants';

const WRITE_GAP_MS = 15_000;
let lastWrite = 0;

function store(): Storage | null {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function readLastActivity(): number | null {
  const raw = store()?.getItem(LAST_ACTIVITY_KEY);
  if (!raw) return null;
  const at = Number(raw);
  return Number.isFinite(at) ? at : null;
}

export function touchActivity(force = false): void {
  const now = Date.now();
  if (!force && now - lastWrite < WRITE_GAP_MS) return;
  lastWrite = now;
  store()?.setItem(LAST_ACTIVITY_KEY, String(now));
}

export function sessionIdleExpired(): boolean {
  const at = readLastActivity();
  if (at == null) return false;
  return Date.now() - at > SESSION_IDLE_MS;
}

export function clearActivity(): void {
  lastWrite = 0;
  store()?.removeItem(LAST_ACTIVITY_KEY);
}
