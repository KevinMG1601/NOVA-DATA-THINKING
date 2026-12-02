import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import { clearDemoToken, getDemoToken as readDemoToken, setDemoToken } from '@/services/demoSession';
import { getFirebaseAuth, initFirebaseAuth } from '@/config/firebase';
import { apiClient } from '@/services/apiClient';
import type { AppConfig, MeResponse } from '@/types';

let demoMode = false;

export function isDemoMode(): boolean {
  return demoMode;
}

export function getDemoToken(): string | null {
  return readDemoToken();
}

export async function fetchConfig(): Promise<AppConfig> {
  const config = await apiClient<AppConfig>('/api/config');
  demoMode = config.demo;
  if (!demoMode) {
    clearDemoToken();
    if (!config.firebase.apiKey || !config.firebase.projectId) {
      throw new Error('Falta configurar Firebase en el servidor.');
    }
  }
  return config;
}

export async function ensureFirebase(config: AppConfig): Promise<void> {
  if (config.demo) return;
  await initFirebaseAuth({
    apiKey: config.firebase.apiKey,
    authDomain: config.firebase.authDomain,
    projectId: config.firebase.projectId,
    messagingSenderId: config.firebase.messagingSenderId || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: config.firebase.appId || import.meta.env.VITE_FIREBASE_APP_ID,
  });
}

const LOGIN_CREDENTIAL_CODES = new Set([
  'auth/invalid-credential',
  'auth/wrong-password',
  'auth/user-not-found',
  'auth/invalid-email',
  'auth/invalid-login-credentials',
]);

export function loginErrorMessage(error: unknown, fallback: string): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: string }).code) : '';
  if (LOGIN_CREDENTIAL_CODES.has(code)) return fallback;
  if (code === 'auth/too-many-requests') return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';
  if (code === 'auth/network-request-failed') return 'No hay conexión. Revisa la red e inténtalo de nuevo.';
  if (code === 'auth/user-disabled') return 'Esta cuenta está deshabilitada.';
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}

export async function loginWithEmail(email: string, password: string): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase Authentication no está inicializado.');
  try {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  } catch (error) {
    throw new Error(loginErrorMessage(error, 'No fue posible ingresar. Revisa tu correo y contraseña.'));
  }
}

export async function loginDemo(userId: string): Promise<void> {
  const result = await apiClient<{ token: string }>('/api/demo-login', {
    method: 'POST',
    body: JSON.stringify({ user: userId }),
  });
  setDemoToken(result.token);
}

export async function logout(): Promise<void> {
  clearDemoToken();
  const auth = getFirebaseAuth();
  if (auth) await signOut(auth);
}

export async function changePassword(currentPassword: string, nextPassword: string): Promise<void> {
  if (demoMode) throw new Error('En la demo no se cambia la contraseña.');
  const user = getFirebaseAuth()?.currentUser;
  if (!user?.email) throw new Error('No hay una sesión activa para cambiar la contraseña.');
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
    await updatePassword(user, nextPassword);
  } catch (error) {
    const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/invalid-login-credentials') {
      throw new Error('La contraseña actual no es correcta.');
    }
    if (code === 'auth/weak-password') {
      throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('Demasiados intentos. Espera un momento e inténtalo de nuevo.');
    }
    throw new Error('No fue posible cambiar la contraseña. Vuelve a ingresar e inténtalo otra vez.');
  }
}

export async function getIdToken(forceRefresh = false): Promise<string | null> {
  if (demoMode) return getDemoToken();
  const user = getFirebaseAuth()?.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

export function subscribeFirebaseUser(listener: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    listener(null);
    return () => undefined;
  }
  return auth.onAuthStateChanged(listener);
}

export async function fetchMe(): Promise<MeResponse> {
  return apiClient<MeResponse>('/api/me');
}
