export interface RankInput {
  branch: string;
  sede: string;
  ok: boolean;
  totalCents: number;
  count: number;
  ultimaCents: number | null;
  ultimaAt: string | null;
  error?: string;
}

export interface RankedSede extends RankInput {
  place: number | null;
  share: number | null;
}

/** Las sedes conectadas van de mayor a menor venta. Las que no responden quedan al final, fuera del orden. */
export function rankSedes(points: RankInput[]): RankedSede[] {
  const live = points
    .filter((point) => point.ok)
    .sort((left, right) => right.totalCents - left.totalCents || left.sede.localeCompare(right.sede, 'es'));
  const total = live.reduce((sum, point) => sum + point.totalCents, 0);
  const ranked = live.map((point, index) => ({
    ...point,
    place: index + 1,
    share: total > 0 ? point.totalCents / total : 0,
  }));
  const offline = points
    .filter((point) => !point.ok)
    .map((point) => ({ ...point, place: null, share: null }));
  return [...ranked, ...offline];
}

/** Cuántos puestos subió o bajó respecto a la lectura anterior. */
export function placeMovement(before: number | undefined, place: number | null): string {
  if (place == null) return '';
  if (before == null || before === place) return 'Sin cambio';
  const rose = before - place;
  if (rose > 0) return rose === 1 ? '1 puesto' : `${rose} puestos`;
  const fell = place - before;
  return fell === 1 ? 'Bajó 1 puesto' : `Bajó ${fell} puestos`;
}

export function tookFirstPlace(previousLeader: string | null, leader: string | null): boolean {
  return Boolean(previousLeader && leader && previousLeader !== leader);
}
