import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  api: vi.fn(),
  currentUser: { email: 'caja@carbones.test', getIdToken: vi.fn() } as null | { email?: string; getIdToken: ReturnType<typeof vi.fn> },
  authEnabled: true,
  signIn: vi.fn(),
  signOut: vi.fn(),
  reauth: vi.fn(),
  updatePassword: vi.fn(),
  credential: vi.fn(() => 'cred'),
  onAuthStateChanged: vi.fn(() => () => undefined),
}));
vi.mock('@/services/apiClient', () => ({ apiClient: mocks.api }));
vi.mock('@/config/firebase', () => ({
  getFirebaseAuth: () => (mocks.authEnabled
    ? { currentUser: mocks.currentUser, onAuthStateChanged: mocks.onAuthStateChanged }
    : null),
  initFirebaseAuth: vi.fn(),
}));
vi.mock('firebase/auth', () => ({
  EmailAuthProvider: { credential: mocks.credential },
  reauthenticateWithCredential: mocks.reauth,
  signInWithEmailAndPassword: mocks.signIn,
  signOut: mocks.signOut,
  updatePassword: mocks.updatePassword,
}));
import { DEMO_TOKEN_KEY } from '@/config/constants';
import { changePassword, fetchConfig, getIdToken, loginDemo, loginErrorMessage, loginWithEmail, logout, isDemoMode, subscribeFirebaseUser } from './authService';
import { getDemoToken } from './demoSession';

describe('separación Firebase y demo', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => { data.set(k, v); },
      removeItem: (k: string) => { data.delete(k); },
    });
    mocks.authEnabled = true;
    mocks.currentUser = { email: 'caja@carbones.test', getIdToken: vi.fn().mockResolvedValue('firebase-token') };
    mocks.signIn.mockReset();
    mocks.signOut.mockReset();
    mocks.reauth.mockReset();
    mocks.updatePassword.mockReset();
  });

  it('descarta tokens demo al entrar en producción', async () => {
    sessionStorage.setItem(DEMO_TOKEN_KEY, 'old-demo');
    mocks.api.mockResolvedValue({ demo: false, firebase: { apiKey: 'public-key', projectId: 'project' } });
    await fetchConfig();
    expect(sessionStorage.getItem(DEMO_TOKEN_KEY)).toBeNull();
    expect(getDemoToken()).toBeNull();
    expect(await getIdToken()).toBe('firebase-token');
    expect(isDemoMode()).toBe(false);
  });

  it('en producción getIdToken no lee la clave demo aunque exista residual', async () => {
    mocks.api.mockResolvedValue({ demo: false, firebase: { apiKey: 'public-key', projectId: 'project' } });
    await fetchConfig();
    sessionStorage.setItem(DEMO_TOKEN_KEY, 'should-ignore');
    expect(await getIdToken()).toBe('firebase-token');
  });

  it('falla si el servidor real no configura Firebase', async () => {
    mocks.api.mockResolvedValue({ demo: false, firebase: {} });
    await expect(fetchConfig()).rejects.toThrow('Falta configurar Firebase');
  });

  it('permite el token de demo solo en demo', async () => {
    mocks.api.mockResolvedValue({ demo: true, firebase: {} });
    await fetchConfig();
    sessionStorage.setItem(DEMO_TOKEN_KEY, 'local-demo');
    expect(await getIdToken()).toBe('local-demo');
  });

  it('loginDemo escribe solo en el store demo', async () => {
    mocks.api
      .mockResolvedValueOnce({ demo: true, firebase: {} })
      .mockResolvedValueOnce({ token: 'tok-1' });
    await fetchConfig();
    await loginDemo('user-1');
    expect(getDemoToken()).toBe('tok-1');
    expect(sessionStorage.getItem(DEMO_TOKEN_KEY)).toBe('tok-1');
  });

  it('sin Firebase no inicia sesión y el cierre igual borra el token demo', async () => {
    mocks.authEnabled = false;
    await expect(loginWithEmail('caja@carbones.test', 'secreto')).rejects.toThrow('Firebase Authentication no está inicializado');
    sessionStorage.setItem(DEMO_TOKEN_KEY, 'demo');
    await logout();
    expect(sessionStorage.getItem(DEMO_TOKEN_KEY)).toBeNull();
    expect(mocks.signOut).not.toHaveBeenCalled();
    const listener = vi.fn();
    subscribeFirebaseUser(listener);
    expect(listener).toHaveBeenCalledWith(null);
  });

  it('traduce los errores de Firebase al cambiar la contraseña', async () => {
    mocks.api.mockResolvedValue({ demo: true, firebase: {} });
    await fetchConfig();
    await expect(changePassword('actual', 'nueva')).rejects.toThrow('En la demo no se cambia la contraseña');

    mocks.api.mockResolvedValue({ demo: false, firebase: { apiKey: 'public-key', projectId: 'project' } });
    await fetchConfig();
    mocks.reauth.mockRejectedValueOnce({ code: 'auth/wrong-password' });
    await expect(changePassword('mala', 'nueva123')).rejects.toThrow('La contraseña actual no es correcta');
    mocks.reauth.mockResolvedValueOnce(undefined);
    mocks.updatePassword.mockRejectedValueOnce({ code: 'auth/weak-password' });
    await expect(changePassword('actual', '123')).rejects.toThrow('al menos 6 caracteres');
    mocks.reauth.mockResolvedValueOnce(undefined);
    mocks.updatePassword.mockRejectedValueOnce({ code: 'auth/too-many-requests' });
    await expect(changePassword('actual', 'nueva123')).rejects.toThrow('Demasiados intentos');
    mocks.currentUser = { getIdToken: vi.fn() };
    await expect(changePassword('actual', 'nueva123')).rejects.toThrow('No hay una sesión activa');
  });

  it('traduce el ingreso: credenciales, red y usuario sin acceso en la API', async () => {
    const fallback = 'No fue posible ingresar. Revisa tu correo y contraseña.';
    expect(loginErrorMessage({ code: 'auth/invalid-credential' }, fallback)).toBe(fallback);
    expect(loginErrorMessage({ code: 'auth/too-many-requests' }, fallback)).toBe('Demasiados intentos. Espera un momento e inténtalo de nuevo.');
    expect(loginErrorMessage({ code: 'auth/network-request-failed' }, fallback)).toBe('No hay conexión. Revisa la red e inténtalo de nuevo.');
    expect(loginErrorMessage({ code: 'auth/user-disabled' }, fallback)).toBe('Esta cuenta está deshabilitada.');
    expect(loginErrorMessage(new Error('Tu usuario no tiene acceso asignado.'), fallback)).toBe('Tu usuario no tiene acceso asignado.');

    mocks.signIn.mockRejectedValueOnce({ code: 'auth/invalid-credential' });
    await expect(loginWithEmail('caja@carbones.test', 'mala')).rejects.toThrow(fallback);
    mocks.signIn.mockRejectedValueOnce({ code: 'auth/network-request-failed' });
    await expect(loginWithEmail('caja@carbones.test', 'secreto')).rejects.toThrow('No hay conexión');
  });

  it('en producción sin usuario activo no hay token', async () => {
    mocks.api.mockResolvedValue({ demo: false, firebase: { apiKey: 'public-key', projectId: 'project' } });
    await fetchConfig();
    mocks.currentUser = null;
    expect(await getIdToken()).toBeNull();
  });
});
