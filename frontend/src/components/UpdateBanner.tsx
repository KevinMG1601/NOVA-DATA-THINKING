import { useEffect, useState } from 'react';
import { onAppUpdate } from '@/pwa/register';
import { onSwUpdateError } from '@/pwa/swUpdateErrors';
import { useToast } from '@/context/ToastContext';

export function UpdateBanner() {
  const [reload, setReload] = useState<(() => Promise<void>) | null>(null);
  const [busy, setBusy] = useState(false);
  const { push } = useToast();

  useEffect(() => onAppUpdate((next) => setReload(() => next)), []);
  useEffect(() => onSwUpdateError((message) => push(message)), [push]);

  if (!reload) return null;

  return (
    <div className="app-banner update" role="status">
      <span>Hay una versión nueva. Actualiza para no quedarte con datos viejos.</span>
      <button
        type="button"
        className="btn btn-primary"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void reload();
        }}
      >
        Actualizar
      </button>
    </div>
  );
}
