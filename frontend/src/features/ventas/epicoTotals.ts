import type { EpicoRangoPunto } from '@/services/epicoService';

/** Suma la venta Epico del rango. Sedes sin conexión o días fallidos aportan 0. */
export function sumEpicoRangeCents(puntos: EpicoRangoPunto[]): number {
  return puntos.reduce((sum, punto) => {
    if (!punto.ok) return sum;
    return sum + punto.dias.reduce((daySum, day) => daySum + (day.total_cents ?? 0), 0);
  }, 0);
}
