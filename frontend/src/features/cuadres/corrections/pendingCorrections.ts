import type { Role } from '@/types';
import { fieldLabel } from '@/utils/correctionFields';

export interface PendingCorrectionItem {
  id: string;
  cash_id: string;
  branch: string;
  date: string;
  shift: string;
  status: string;
  fields: string[];
  origin: string;
  assignee_type: string;
}

export function seesPendingCorrections(role: Role | null | undefined): boolean {
  return role === 'cajero' || role === 'administrador' || role === 'tesoreria' || role === 'superadmin';
}

export function correctionLead(role: Role | null | undefined, count: number): string {
  if (role === 'tesoreria') {
    return count === 1
      ? 'Ya respondieron. Falta cerrar la solicitud.'
      : 'Ya respondieron. Faltan por cerrar.';
  }
  if (role === 'administrador') return 'Tesorería te pidió corregir estos cuadres.';
  if (role === 'cajero') return 'El administrador te pidió corregir estos cuadres.';
  return 'Hay solicitudes de corrección pendientes.';
}

export function correctionFieldSummary(fields: string[]): string {
  const labels = fields.map((field) => fieldLabel(field)).filter(Boolean);
  if (!labels.length) return 'Cuadre';
  return labels.slice(0, 2).join(' · ');
}

export function correctionCardLines(
  items: PendingCorrectionItem[],
  branchName: (id: string) => string,
): Array<{ id: string; to: string; title: string; detail: string; status: string }> {
  return items.map((item) => ({
    id: item.id,
    to: `/app/cuadres/${item.cash_id}`,
    title: `${branchName(item.branch)} · ${item.date} · ${item.shift}`,
    detail: correctionFieldSummary(item.fields),
    status: item.status,
  }));
}
