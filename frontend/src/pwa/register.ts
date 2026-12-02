import { reportSwUpdateError } from '@/pwa/swUpdateErrors';

export type UpdateHandler = (reload: () => Promise<void>) => void;

let notifyUpdate: UpdateHandler | null = null;
let pendingReload: (() => Promise<void>) | null = null;

export function onAppUpdate(handler: UpdateHandler): () => void {
  notifyUpdate = handler;
  if (pendingReload) handler(pendingReload);
  return () => {
    if (notifyUpdate === handler) notifyUpdate = null;
  };
}

function listenForChecks(check: () => void): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  window.addEventListener('focus', check);
  window.addEventListener('online', check);
  window.addEventListener('pageshow', check);
}

export function registerPwa(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  void import('virtual:pwa-register').then(({ registerSW }) => {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        pendingReload = async () => {
          await updateSW(true);
        };
        notifyUpdate?.(pendingReload);
        void pendingReload();
      },
      onRegisteredSW(_url, registration) {
        if (!registration) return;
        const check = () => {
          void fetch(`/sw.js?t=${Date.now()}`, { cache: 'no-store' })
            .catch((error) => reportSwUpdateError(error));
          void registration.update().catch((error) => reportSwUpdateError(error));
        };
        check();
        window.setInterval(check, 2 * 60 * 1000);
        listenForChecks(check);
      },
      onRegisterError(error) {
        reportSwUpdateError(error);
      },
    });
  }).catch((error) => reportSwUpdateError(error));
}
