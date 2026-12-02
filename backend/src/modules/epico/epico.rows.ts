import { ventasDelDia, ventasEntre } from './epico.client.js';
import { ventasMysqlEntre } from './epico.mysql.js';
import type { EpicoSede } from './epico.config.js';
import type { EpicoRow } from './epico.client.js';

/** Enruta la lectura según el tipo de conexión de la sede (web o MySQL directo). */
export function rowsEntre(sede: EpicoSede, desde: Date, hasta: Date): Promise<EpicoRow[]> {
  return sede.kind === 'mysql' ? ventasMysqlEntre(sede, desde, hasta) : ventasEntre(sede, desde, hasta);
}

export function rowsDelDia(sede: EpicoSede, iso: string): Promise<EpicoRow[]> {
  if (sede.kind === 'mysql') {
    return ventasMysqlEntre(sede, new Date(`${iso}T00:00:00`), new Date(`${iso}T23:59:59`));
  }
  return ventasDelDia(sede, iso);
}
