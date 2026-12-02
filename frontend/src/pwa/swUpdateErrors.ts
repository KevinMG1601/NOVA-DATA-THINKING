export type SwErrorHandler = (message: string) => void;

let notifyError: SwErrorHandler | null = null;
let lastToastAt = Number.NEGATIVE_INFINITY;
const TOAST_COOLDOWN_MS = 60_000;

export function onSwUpdateError(handler: SwErrorHandler): () => void {
  notifyError = handler;
  return () => {
    if (notifyError === handler) notifyError = null;
  };
}

/** Log + toast suave con cooldown anti-spam. */
export function reportSwUpdateError(
  error: unknown,
  now: () => number = Date.now,
  log: (msg: string, err: unknown) => void = (msg, err) => console.warn(msg, err),
): void {
  log('[pwa] Falló la actualización del service worker', error);
  const t = now();
  if (t - lastToastAt < TOAST_COOLDOWN_MS) return;
  lastToastAt = t;
  notifyError?.('No pudimos buscar actualizaciones. Revisa tu conexión; lo intentaremos de nuevo...');
}

export function resetSwUpdateErrorStateForTests(): void {
  lastToastAt = Number.NEGATIVE_INFINITY;
  notifyError = null;
}
