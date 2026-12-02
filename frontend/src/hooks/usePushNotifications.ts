import { useCallback, useEffect, useState } from 'react';
import { queryClient, queryKeys } from '@/app/queryClient';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  disablePush,
  enablePush,
  listenForegroundPush,
  pushPermission,
  pushRuntimeReady,
  storedPushToken,
  syncPushTokenIfGranted,
} from '@/services/pushService';

export type PushStatus = 'demo' | 'unavailable' | 'denied' | 'off' | 'on';

export function usePushNotifications() {
  const { config, sessionActive } = useAuth();
  const [status, setStatus] = useState<PushStatus>('off');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(() => {
    if (config?.demo) {
      setStatus('demo');
      return;
    }
    const permission = pushPermission();
    if (permission === 'unsupported' || !pushRuntimeReady()) {
      setStatus('unavailable');
      return;
    }
    if (permission === 'denied') {
      setStatus('denied');
      return;
    }
    setStatus(permission === 'granted' && storedPushToken() ? 'on' : 'off');
  }, [config?.demo]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!sessionActive || config?.demo) return;
    void syncPushTokenIfGranted(config).finally(refresh);
  }, [sessionActive, config, refresh]);

  const enable = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      await enablePush(config);
      refresh();
    } catch (next) {
      setError(next instanceof Error ? next.message : 'No se pudieron activar los avisos.');
      refresh();
    } finally {
      setBusy(false);
    }
  }, [config, refresh]);

  const disable = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      await disablePush();
    } finally {
      refresh();
      setBusy(false);
    }
  }, [refresh]);

  return { status, busy, error, enable, disable };
}

export function useForegroundPush(): void {
  const { sessionActive, config } = useAuth();
  const { push } = useToast();

  useEffect(() => {
    if (!sessionActive || config?.demo) return;
    void syncPushTokenIfGranted(config);
    let stop: () => void = () => undefined;
    void listenForegroundPush((payload) => {
      const title = payload.notification?.title || payload.data?.title || 'Nuevo aviso';
      push(title);
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    }).then((unsubscribe) => {
      stop = unsubscribe;
    });
    return () => stop();
  }, [sessionActive, config, push]);
}
