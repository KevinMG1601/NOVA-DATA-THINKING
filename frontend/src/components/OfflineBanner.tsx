import { useEffect, useState } from 'react';

export function OfflineBanner() {
  const [offline, setOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const online = () => setOffline(false);
    const down = () => setOffline(true);
    window.addEventListener('online', online);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', down);
    };
  }, []);

  if (!offline) return null;

  return (
    <div className="app-banner offline" role="status">
      Sin conexión. Se muestran los datos guardados en este teléfono; los cambios nuevos esperan red.
    </div>
  );
}
