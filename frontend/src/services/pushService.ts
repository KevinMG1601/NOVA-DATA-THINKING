import { deleteToken, getMessaging, getToken, isSupported, onMessage, type MessagePayload, type Messaging } from 'firebase/messaging';
import { PUSH_TOKEN_KEY } from '@/config/constants';
import { getFirebaseApp } from '@/config/firebase';
import { isDemoMode } from '@/services/authService';
import { notificationService } from '@/services/notificationService';
import type { AppConfig } from '@/types';

let messaging: Messaging | null = null;
let messagingReady: Promise<Messaging | null> | null = null;

function vapidKey(config?: AppConfig | null): string {
  return config?.firebase.vapidKey || import.meta.env.VITE_FIREBASE_VAPID_KEY || '';
}

function isIos(): boolean {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function pushErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  if (/Registration failed - push service error/i.test(raw) || /push service error/i.test(raw)) {
    return 'Chrome no pudo registrar el aviso. Actualiza Chrome y Google Play, quita VPN o bloqueadores, cierra la app y vuelve a intentar.';
  }
  if (/timed out|tardó demasiado/i.test(raw)) {
    return raw;
  }
  return raw || 'No se pudo registrar este dispositivo.';
}

async function wait(ms: number): Promise<void> {
  await new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function serviceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) throw new Error('Este navegador no puede recibir avisos.');
  const timeoutMs = isIos() ? 25000 : 12000;
  const ready = navigator.serviceWorker.ready;
  const timed = new Promise<never>((_, reject) => {
    window.setTimeout(() => reject(new Error('El servicio de avisos tardó demasiado. Cierra la app y vuelve a abrirla.')), timeoutMs);
  });
  const registration = await Promise.race([ready, timed]);
  if (!registration.active) await wait(800);
  return registration;
}

async function getMessagingInstance(): Promise<Messaging | null> {
  if (messaging) return messaging;
  if (messagingReady) return messagingReady;
  messagingReady = (async () => {
    const app = getFirebaseApp();
    if (!app || isDemoMode() || !(await isSupported())) return null;
    messaging = getMessaging(app);
    return messaging;
  })();
  return messagingReady;
}

export function storedPushToken(): string | null {
  return localStorage.getItem(PUSH_TOKEN_KEY);
}

export function pushPermission(): NotificationPermission | 'unsupported' {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export function pushRuntimeReady(): boolean {
  return Boolean(
    import.meta.env.PROD
    && typeof Notification !== 'undefined'
    && 'serviceWorker' in navigator
    && window.isSecureContext,
  );
}

async function requestToken(instance: Messaging, registration: ServiceWorkerRegistration, key: string): Promise<string> {
  const token = await getToken(instance, { vapidKey: key, serviceWorkerRegistration: registration });
  if (!token) throw new Error('No se pudo registrar este dispositivo.');
  return token;
}

export async function enablePush(config?: AppConfig | null): Promise<string> {
  if (isDemoMode()) throw new Error('En la demo local no se activan avisos emergentes.');
  if (!pushRuntimeReady()) {
    throw new Error('Los avisos se activan en la app publicada (nova.example.com), no en este entorno.');
  }
  const key = vapidKey(config);
  if (!key) throw new Error('Falta la clave VAPID de Firebase.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('No se concedió permiso para avisos.');
  const instance = await getMessagingInstance();
  if (!instance) throw new Error('Este navegador no puede recibir avisos. En iPhone, instala la app en inicio.');
  const registration = await serviceWorkerRegistration();
  let token: string;
  try {
    token = await requestToken(instance, registration, key);
  } catch (error) {
    try {
      const existing = await registration.pushManager.getSubscription();
      if (existing) await existing.unsubscribe();
      await deleteToken(instance).catch(() => undefined);
      await wait(400);
      token = await requestToken(instance, registration, key);
    } catch (retryError) {
      throw new Error(pushErrorMessage(retryError instanceof Error ? retryError : error));
    }
  }
  await notificationService.savePushToken(token);
  localStorage.setItem(PUSH_TOKEN_KEY, token);
  return token;
}

export async function syncPushTokenIfGranted(config?: AppConfig | null): Promise<void> {
  if (isDemoMode() || !pushRuntimeReady() || pushPermission() !== 'granted') return;
  try {
    await enablePush(config);
  } catch {
    // El permiso puede estar dado y el token aún no, o el SW no estar listo.
  }
}

export async function disablePush(): Promise<void> {
  const token = storedPushToken();
  const instance = await getMessagingInstance();
  if (instance) {
    try {
      await deleteToken(instance);
    } catch {
      // Si el token ya no existe en Firebase, igual lo quitamos de la API.
    }
  }
  if (token) {
    try {
      await notificationService.removePushToken(token);
    } catch {
      // Cerrar sesión no debe fallar por esto.
    }
  }
  localStorage.removeItem(PUSH_TOKEN_KEY);
}

export async function listenForegroundPush(onPayload: (payload: MessagePayload) => void): Promise<() => void> {
  const instance = await getMessagingInstance();
  if (!instance) return () => undefined;
  return onMessage(instance, onPayload);
}
