import { randomBytes } from 'node:crypto';
import { AppError, ensure } from '../../shared/errors.js';

const sessions = new Map<string, { uid: string; expires: number }>();

export function createDemoSession(uid: string): string {
  for (const [token, session] of sessions) {
    if (session.expires < Date.now()) sessions.delete(token);
  }
  ensure(sessions.size < 1000, 'Demasiadas sesiones de prueba.', 429, 'RATE_LIMITED');
  const token = randomBytes(32).toString('base64url');
  sessions.set(token, { uid, expires: Date.now() + 8 * 3600 * 1000 });
  return token;
}

export function consumeDemoSession(token: string): string {
  const session = sessions.get(token);
  ensure(session != null && session.expires > Date.now(), 'La sesión expiró. Vuelve a ingresar.', 401, 'UNAUTHENTICATED');
  return session.uid;
}

export function resetDemoSessions(): void {
  sessions.clear();
}

export function putDemoSession(token: string, uid: string, expires = Date.now() + 8 * 3600 * 1000): void {
  sessions.set(token, { uid, expires });
}

export function demoSessionCount(): number {
  return sessions.size;
}

export { AppError };
