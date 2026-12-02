import { DEMO_TOKEN_KEY } from '@/config/constants';

/**
 * Almacén aislado del token demo (sessionStorage).
 * Producción (Firebase) NUNCA debe leer ni escribir esta clave.
 */
export function getDemoToken(): string | null {
  try {
    return sessionStorage.getItem(DEMO_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setDemoToken(token: string): void {
  sessionStorage.setItem(DEMO_TOKEN_KEY, token);
}

export function clearDemoToken(): void {
  try {
    sessionStorage.removeItem(DEMO_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export function isDemoTokenKey(key: string): boolean {
  return key === DEMO_TOKEN_KEY;
}
