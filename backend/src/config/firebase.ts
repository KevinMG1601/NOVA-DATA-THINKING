import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { AppError } from '../shared/errors.js';
import { env } from './env.js';

export function initFirebase(): void {
  if (env.demo || getApps().length > 0) return;

  const privateKey = env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n');
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    initializeApp({
      credential: applicationDefault(),
      projectId: env.FIREBASE_PROJECT_ID,
    });
    return;
  }
  if (env.FIREBASE_CLIENT_EMAIL && privateKey) {
    initializeApp({
      credential: cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey,
      }),
      projectId: env.FIREBASE_PROJECT_ID,
    });
    return;
  }
  initializeApp({ projectId: env.FIREBASE_PROJECT_ID });
}

export async function verifyFirebaseToken(token: string): Promise<string> {
  const decoded = await getAuth().verifyIdToken(token, true);
  return decoded.uid;
}

export function firebaseAdminConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_APPLICATION_CREDENTIALS
    || (env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY),
  );
}

export async function provisionFirebaseUser(options: {
  uid?: string;
  email: string;
  password?: string;
  displayName: string;
  disabled?: boolean;
}): Promise<{ uid: string; created: boolean }> {
  if (!firebaseAdminConfigured()) {
    throw new AppError('Falta la clave de administrador de Firebase. No se crea el usuario en el sistema.');
  }
  const auth = getAuth();
  try {
    const created = await auth.createUser({
      ...(options.uid ? { uid: options.uid } : {}),
      email: options.email,
      displayName: options.displayName,
      disabled: options.disabled ?? false,
      ...(options.password ? { password: options.password } : {}),
    });
    return { uid: created.uid, created: true };
  } catch (error) {
    if (firebaseCode(error) === 'auth/email-already-exists') {
      const existing = await auth.getUserByEmail(options.email);
      await auth.updateUser(existing.uid, {
        displayName: options.displayName,
        ...(options.password ? { password: options.password } : {}),
        ...(options.disabled == null ? {} : { disabled: options.disabled }),
      });
      return { uid: existing.uid, created: false };
    }
    if (firebaseCode(error) === 'auth/uid-already-exists' && options.uid) {
      const existing = await auth.getUser(options.uid);
      if ((existing.email || '').toLowerCase() !== options.email.toLowerCase()) {
        throw new AppError('Ese UID ya pertenece a otra cuenta de Firebase.');
      }
      await auth.updateUser(existing.uid, {
        displayName: options.displayName,
        ...(options.password ? { password: options.password } : {}),
        ...(options.disabled == null ? {} : { disabled: options.disabled }),
      });
      return { uid: existing.uid, created: false };
    }
    throw firebaseAuthError(error);
  }
}

export async function updateFirebaseAccount(uid: string, options: {
  displayName?: string;
  email?: string;
  password?: string;
  disabled?: boolean;
}): Promise<void> {
  try {
    await getAuth().updateUser(uid, {
      ...(options.displayName ? { displayName: options.displayName } : {}),
      ...(options.email ? { email: options.email } : {}),
      ...(options.password ? { password: options.password } : {}),
      ...(options.disabled == null ? {} : { disabled: options.disabled }),
    });
  } catch (error) {
    if (firebaseCode(error) === 'auth/user-not-found') {
      throw new AppError('Esta cuenta no existe en Firebase.');
    }
    throw firebaseAuthError(error);
  }
}

export async function getFirebaseAccount(uid: string): Promise<{ uid: string; email: string } | null> {
  try {
    const account = await getAuth().getUser(uid);
    return { uid: account.uid, email: (account.email || '').toLowerCase() };
  } catch (error) {
    if (firebaseCode(error) === 'auth/user-not-found') return null;
    throw firebaseAuthError(error);
  }
}

export async function firebaseUserExists(uid: string): Promise<boolean> {
  try {
    await getAuth().getUser(uid);
    return true;
  } catch (error) {
    if (firebaseCode(error) === 'auth/user-not-found') return false;
    throw firebaseAuthError(error);
  }
}

export async function deleteFirebaseAccount(uid: string): Promise<void> {
  try {
    await getAuth().deleteUser(uid);
  } catch (error) {
    if (firebaseCode(error) === 'auth/user-not-found') return;
    throw firebaseAuthError(error);
  }
}

function firebaseCode(error: unknown): string {
  return typeof error === 'object' && error && 'code' in error ? String((error as { code: string }).code) : '';
}

function firebaseAuthError(error: unknown): AppError {
  const code = firebaseCode(error);
  if (code === 'auth/invalid-email') return new AppError('El correo no es válido.');
  if (code === 'auth/invalid-password' || code === 'auth/weak-password') {
    return new AppError('La contraseña debe tener al menos 8 caracteres.');
  }
  if (code === 'auth/uid-already-exists') return new AppError('Ese usuario ya existe.');
  if (code === 'auth/email-already-exists') return new AppError('Ese correo ya está en uso.');
  return new AppError('No se pudo crear o actualizar la cuenta en Firebase.');
}
