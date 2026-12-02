import type { DbClient } from '../../config/database.js';
import { validDate } from '../../shared/dates.js';
import { AppError, ensure } from '../../shared/errors.js';
import { detalle, resumen, ultimaVenta } from './epico.math.js';
import { epicoWindow } from './epico-window.js';
import { loadEnabledSedes, loadSede } from './epico.settings.js';
import { rowsDelDia, rowsEntre } from './epico.rows.js';

export { resumen, detalle } from './epico.math.js';
export type { VentasResumen, VentaDetalle } from './epico.math.js';

/**
 * Capa de negocio sobre el cliente de Epico. Las credenciales de cada sede se
 * leen de la base (epico.settings.ts). Convierte a centavos y desglosa por
 * método de pago (Efectivo / Datáfono / Transferencia) para el cuadre.
 */

/** Ventas de un día (YYYY-MM-DD) para una sede: resumen + detalle. */
export async function ventasDia(db: DbClient, branchId: string, iso: string, incluirDetalle = false) {
  const sede = await loadSede(db, branchId);
  const rows = await rowsDelDia(sede, iso);
  return {
    branch: branchId,
    sede: sede.nombre,
    fecha: iso,
    resumen: resumen(rows),
    ...(incluirDetalle ? { ventas: detalle(rows) } : {}),
  };
}

/** Ventas entre dos instantes ISO (para conciliar un cuadre por franja horaria). */
export async function ventasFranja(db: DbClient, branchId: string, desdeIso: string, hastaIso: string, incluirDetalle = true) {
  const sede = await loadSede(db, branchId);
  const desde = new Date(desdeIso);
  const hasta = new Date(hastaIso);
  if (Number.isNaN(desde.getTime()) || Number.isNaN(hasta.getTime())) {
    throw new AppError('Fechas inválidas. Usa formato ISO (YYYY-MM-DDTHH:mm).', 400, 'BAD_REQUEST');
  }
  if (hasta < desde) {
    throw new AppError('La fecha final no puede ser anterior a la inicial.', 400, 'BAD_REQUEST');
  }
  const rows = await rowsEntre(sede, desde, hasta);
  return {
    branch: branchId,
    sede: sede.nombre,
    desde: desdeIso,
    hasta: hastaIso,
    resumen: resumen(rows),
    ...(incluirDetalle ? { ventas: detalle(rows) } : {}),
  };
}

export interface ArqueoVentaParams {
  branchId: string;
  date: string; // YYYY-MM-DD
  allDay: boolean; // arqueo único de todo el día
  sequence: number; // 1 primer arqueo, 2 segundo
  declaredClose?: string | null; // HH:mm hora de cierre declarada
  prevClose?: string | null; // HH:mm cierre del primer arqueo (para el 2do)
  sendTime?: string | null; // HH:mm hora de envío (respaldo del 2do)
  incluirDetalle?: boolean;
}

/**
 * Venta real de Epico para un arqueo, con la ventana calculada según las reglas
 * del negocio y las horas configuradas de la sede. Es la fuente del valor de
 * venta del cuadre (el admin solo revisa / corrige).
 */
export async function ventasDeArqueo(db: DbClient, params: ArqueoVentaParams) {
  const sede = await loadSede(db, params.branchId);
  const window = epicoWindow({
    date: params.date,
    allDay: params.allDay,
    sequence: params.sequence,
    openingTime: sede.openingTime,
    nightCloseTime: sede.nightCloseTime,
    declaredClose: params.declaredClose ?? null,
    prevClose: params.prevClose ?? null,
    sendTime: params.sendTime ?? null,
  });
  const rows = await rowsEntre(sede, new Date(window.from), new Date(window.to));
  return {
    branch: params.branchId,
    sede: sede.nombre,
    desde: window.from,
    hasta: window.to,
    resumen: resumen(rows),
    ...(params.incluirDetalle ? { ventas: detalle(rows) } : {}),
  };
}

/** Prueba de conexión: login + ventas de hoy de una sede. Para el botón "Probar". */
export async function testIntegration(db: DbClient, branchId: string, iso: string) {
  const sede = await loadSede(db, branchId);
  const rows = await rowsDelDia(sede, iso);
  return { ok: true as const, sede: sede.nombre, fecha: iso, count: rows.length, total_cents: resumen(rows).total_cents };
}

/** Dashboard: ventas de un día para todas las sedes activas. */
export async function dashboard(db: DbClient, iso: string) {
  const sedes = await loadEnabledSedes(db);
  const puntos = await Promise.all(
    sedes.map(async (sede) => {
      try {
        const rows = await rowsDelDia(sede, iso);
        return { branch: sede.branchId, sede: sede.nombre, ok: true as const, resumen: resumen(rows), ultima: ultimaVenta(rows) };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Error desconocido';
        return { branch: sede.branchId, sede: sede.nombre, ok: false as const, error: message };
      }
    }),
  );
  const total_cents = puntos.reduce((sum, p) => sum + (p.ok ? p.resumen.total_cents : 0), 0);
  return { fecha: iso, total_cents, puntos };
}

function daysInRange(from: string, to: string): string[] {
  const start = validDate(from);
  const end = validDate(to);
  ensure(end >= start, 'La fecha final no puede ser anterior a la inicial.', 400, 'BAD_REQUEST');
  const days: string[] = [];
  const [year, month, day] = start.split('-').map(Number);
  const cursor = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  const [endYear, endMonth, endDay] = end.split('-').map(Number);
  const last = new Date(Date.UTC(endYear ?? 0, (endMonth ?? 1) - 1, endDay ?? 1));
  while (cursor <= last) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  ensure(days.length <= 31, 'El rango no puede pasar de 31 días.', 400, 'BAD_REQUEST');
  return days;
}

/** Venta de Epico por sede y por día, para la tabla de semana o mes. */
export async function ventasRango(db: DbClient, from: string, to: string) {
  const days = daysInRange(from, to);
  const sedes = await loadEnabledSedes(db);
  const puntos = await Promise.all(sedes.map(async (sede) => {
    const dias: Array<{
      fecha: string;
      total_cents: number | null;
      count: number | null;
      efectivo_cents: number | null;
      datafono_cents: number | null;
      transferencia_cents: number | null;
      otros_cents: number | null;
    }> = [];
    let error: string | undefined;
    for (const iso of days) {
      try {
        const rows = await rowsDelDia(sede, iso);
        const totals = resumen(rows);
        dias.push({
          fecha: iso,
          total_cents: totals.total_cents,
          count: totals.count,
          efectivo_cents: totals.efectivo_cents,
          datafono_cents: totals.datafono_cents,
          transferencia_cents: totals.transferencia_cents,
          otros_cents: totals.otros_cents,
        });
      } catch (cause) {
        error = cause instanceof Error ? cause.message : 'Error desconocido';
        dias.push({
          fecha: iso,
          total_cents: null,
          count: null,
          efectivo_cents: null,
          datafono_cents: null,
          transferencia_cents: null,
          otros_cents: null,
        });
      }
    }
    const any = dias.some((day) => day.total_cents != null);
    return {
      branch: sede.branchId,
      sede: sede.nombre,
      ok: any,
      ...(error && !any ? { error } : {}),
      dias,
    };
  }));
  return { from: days[0] ?? from, to: days[days.length - 1] ?? to, puntos };
}
