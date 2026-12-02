import { z } from 'zod';

/**
 * Configuración de un punto (sede) en Epico POS.
 * Ya NO se lee de variables de entorno: se administra desde la base de datos
 * (ver epico.settings.ts), para que cada entorno (prueba / producción en la VPS)
 * tenga sus propias credenciales, editables desde el módulo de configuración.
 */
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const SedeSchema = z.object({
  branchId: z.string().min(1),
  nombre: z.string().min(1),
  baseUrl: z.string().url(),
  username: z.string().min(1),
  password: z.string().min(1),
  /** Hora de apertura 'HH:mm' para la ventana de ventas (default 08:00). */
  openingTime: z.string().regex(HHMM).default('08:00'),
  /** Hora de cierre nocturno 'HH:mm' del día siguiente, para el arqueo de todo el día (default 02:00). */
  nightCloseTime: z.string().regex(HHMM).default('02:00'),
});

export type EpicoConnKind = 'web' | 'mysql';

/**
 * Sede lista para consultar. Según `kind`:
 *  - 'web': login web + /sales/search (baseUrl, username, password). Falla si hay captcha.
 *  - 'mysql': consulta directa al MySQL local de la sede (por túnel SSH al VPS).
 *    Reutiliza username/password como credenciales MySQL.
 */
export interface EpicoSede {
  branchId: string;
  nombre: string;
  baseUrl: string;
  username: string;
  password: string;
  openingTime: string;
  nightCloseTime: string;
  kind: EpicoConnKind;
  mysqlHost?: string;
  mysqlPort?: number;
  mysqlDatabase?: string;
}

export const DEFAULT_OPENING_TIME = '08:00';
export const DEFAULT_NIGHT_CLOSE_TIME = '02:00';
