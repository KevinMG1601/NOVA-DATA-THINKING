import { afterEach, describe, expect, it, vi } from 'vitest';
import { LAST_ACTIVITY_KEY, SESSION_IDLE_MS } from '@/config/constants';
import { ApiError } from '@/services/apiClient';
import { loginErrorMessage } from '@/services/authService';
import { clearActivity, sessionIdleExpired, touchActivity } from '@/services/sessionActivity';
import {
  authArrival,
  completeLoginProfile,
  prepareLoginActivity,
  shouldCommitProfile,
} from '@/services/loginSession';

describe('el ingreso no vuelve a ocultar un correo válido', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    clearActivity();
  });

  function memoryStorage() {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
      removeItem: (key: string) => { data.delete(key); },
      clear: () => { data.clear(); },
    });
  }

  it('llegar un usuario de Firebase no sube la revisión, así el perfil sí se guarda', () => {
    let revision = 0;
    const clearSession = () => { revision += 1; };
    const started = revision;
    const arrival = authArrival({ uid: 'cajero-1' }, false);
    if (arrival === 'signed-out') clearSession();
    expect(arrival).toBe('load-profile');
    expect(shouldCommitProfile(started, revision)).toBe(true);
  });

  it('borrar la sesión al llegar el usuario descarta el perfil', () => {
    let revision = 0;
    const clearSession = () => { revision += 1; };
    const started = revision;
    clearSession();
    expect(shouldCommitProfile(started, revision)).toBe(false);
  });

  it('una sesión vencida se limpia antes de ingresar y no cierra la cuenta nueva', () => {
    memoryStorage();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-01T00:00:00.000Z'));
    touchActivity(true);
    vi.setSystemTime(new Date(Date.now() + SESSION_IDLE_MS + 1));
    expect(sessionIdleExpired()).toBe(true);
    expect(authArrival({ uid: 'cajero-1' }, sessionIdleExpired())).toBe('idle-logout');

    prepareLoginActivity(clearActivity, () => touchActivity(true));
    expect(localStorage.getItem(LAST_ACTIVITY_KEY)).toBeTruthy();
    expect(sessionIdleExpired()).toBe(false);
    expect(authArrival({ uid: 'cajero-1' }, sessionIdleExpired())).toBe('load-profile');
  });

  it('sin usuario sí cierra la sesión', () => {
    expect(authArrival(null, false)).toBe('signed-out');
  });

  it('si la API rechaza el perfil, se cierra Firebase y el mensaje no habla de la contraseña', async () => {
    const logout = vi.fn(async () => undefined);
    const denied = new ApiError('Tu usuario no tiene acceso asignado.', 403);
    await expect(completeLoginProfile(async () => { throw denied; }, logout)).rejects.toBe(denied);
    expect(logout).toHaveBeenCalledOnce();
    expect(loginErrorMessage(denied, 'No fue posible ingresar. Revisa tu correo y contraseña.')).toBe(
      'Tu usuario no tiene acceso asignado.',
    );
  });

  it('un perfil cargado no cierra la sesión', async () => {
    const logout = vi.fn(async () => undefined);
    const loadProfile = vi.fn(async () => undefined);
    await completeLoginProfile(loadProfile, logout);
    expect(loadProfile).toHaveBeenCalledOnce();
    expect(logout).not.toHaveBeenCalled();
  });
});
