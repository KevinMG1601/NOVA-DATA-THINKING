import { apiBlob, apiClient } from '@/services/apiClient';
import { todayBogota } from '@/utils/dates';

export interface VpsByteUsage {
  total_bytes: number;
  used_bytes: number;
  free_bytes: number;
  used_percent: number;
  total_label: string;
  used_label: string;
  free_label: string;
}

export interface VpsMetrics {
  hostname: string;
  platform: string;
  arch: string;
  cpu_count: number;
  load: { one: number; five: number; fifteen: number };
  uptime_seconds: number;
  uptime_label: string;
  memory: VpsByteUsage;
  process_rss_bytes: number;
  process_rss_label: string;
  disk: VpsByteUsage | null;
  collected_at: string;
}

/** Nombre de respaldo si el navegador no deja leer la cabecera `Content-Disposition`. */
export function backupFallbackName(date = new Date()): string {
  return `operacion-${todayBogota(date)}.dump`;
}

export const systemService = {
  vps: () => apiClient<VpsMetrics>('/api/system/vps'),
  /** Pide el backup al servidor y lo guarda en el dispositivo. Devuelve el nombre del archivo. */
  downloadBackup: async (): Promise<string> => {
    // El servidor exige JSON en todo POST, aunque este no lleve datos.
    const { blob, filename } = await apiBlob('/api/system/backup', { method: 'POST', body: '{}' });
    const name = filename === 'evidencia' ? backupFallbackName() : filename;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return name;
  },
};
