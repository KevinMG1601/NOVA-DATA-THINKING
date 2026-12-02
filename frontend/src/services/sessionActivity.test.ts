import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LAST_ACTIVITY_KEY, SESSION_IDLE_MS } from '@/config/constants';
import { clearActivity, readLastActivity, sessionIdleExpired, touchActivity } from './sessionActivity';

describe('inactividad de sesión', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
      removeItem: (key: string) => { data.delete(key); },
      clear: () => { data.clear(); },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    clearActivity();
  });

  it('no vence si nunca hubo actividad', () => {
    expect(sessionIdleExpired()).toBe(false);
  });

  it('vence después de una semana sin uso', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-12T00:00:00.000Z'));
    touchActivity(true);
    vi.setSystemTime(new Date(Date.now() + SESSION_IDLE_MS + 1));
    expect(sessionIdleExpired()).toBe(true);
  });

  it('sigue vigente si hubo actividad reciente', () => {
    touchActivity(true);
    expect(localStorage.getItem(LAST_ACTIVITY_KEY)).toBeTruthy();
    expect(sessionIdleExpired()).toBe(false);
  });

  it('no reescribe el storage en cada evento, salvo que se fuerce', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-12T00:00:00.000Z'));
    touchActivity(true);
    const first = localStorage.getItem(LAST_ACTIVITY_KEY);
    vi.setSystemTime(new Date(Date.now() + 1_000));
    touchActivity();
    expect(localStorage.getItem(LAST_ACTIVITY_KEY)).toBe(first);
    vi.setSystemTime(new Date(Date.now() + 15_000));
    touchActivity();
    expect(localStorage.getItem(LAST_ACTIVITY_KEY)).not.toBe(first);
  });

  it('ignora un valor guardado que no es número y limpia la marca', () => {
    localStorage.setItem(LAST_ACTIVITY_KEY, 'ayer');
    expect(readLastActivity()).toBeNull();
    expect(sessionIdleExpired()).toBe(false);
    clearActivity();
    expect(localStorage.getItem(LAST_ACTIVITY_KEY)).toBeNull();
  });

  it('no vence en el último milisegundo de la semana', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-12T00:00:00.000Z'));
    touchActivity(true);
    vi.setSystemTime(new Date(Date.now() + SESSION_IDLE_MS));
    expect(sessionIdleExpired()).toBe(false);
  });
});
