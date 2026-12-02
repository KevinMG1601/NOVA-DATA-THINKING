import { initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let initialization: Promise<Auth> | null = null;

export async function initFirebaseAuth(options: FirebaseOptions): Promise<Auth> {
  if (!initialization) {
    initialization = (async () => {
      app = initializeApp(options);
      auth = getAuth(app);
      await setPersistence(auth, browserLocalPersistence);
      await auth.authStateReady();
      return auth;
    })();
  }
  return initialization;
}

export function getFirebaseAuth(): Auth | null {
  return auth;
}

export function getFirebaseApp(): FirebaseApp | null {
  return app;
}
