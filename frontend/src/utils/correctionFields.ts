import { DENOMINATIONS } from '@/types';
import { formatCOP } from '@/utils/money';

export const CORRECTION_REASONS = [
  'Valor incorrecto',
  'Evidencia faltante',
  'Evidencia ilegible',
  'Movimiento no registrado',
  'Información incompleta',
  'Inconsistencia con el sistema',
  'Otro',
] as const;

export type CorrectionOwner = 'cashier' | 'admin';

export interface CorrectionFieldDef {
  id: string;
  label: string;
  owner: CorrectionOwner;
  hint?: string;
  selectable?: boolean;
  aliases?: string[];
}

export const CORRECTION_FIELDS: CorrectionFieldDef[] = [
  {
    id: 'cash',
    label: 'Efectivo',
    owner: 'cashier',
    hint: 'Puede cambiar la cantidad de billetes o monedas registradas.',
    aliases: ['denominations'],
  },
  {
    id: 'card',
    label: 'Datáfono',
    owner: 'cashier',
    hint: 'Puede cambiar el valor o agregar evidencia. No puede eliminar evidencias ya enviadas.',
    aliases: ['card_evidence'],
  },
  {
    id: 'transfer',
    label: 'Transferencias',
    owner: 'cashier',
    hint: 'Puede cambiar el valor o agregar evidencia. No puede eliminar evidencias ya enviadas.',
    aliases: ['transfer_evidence'],
  },
  {
    id: 'expenses',
    label: 'Gastos',
    owner: 'cashier',
    hint: 'Puede agregar un gasto faltante. Los gastos ya registrados se conservan.',
  },
  {
    id: 'pos_evidence',
    label: 'Tirilla de reporte',
    owner: 'cashier',
    hint: 'Puede subir evidencia nueva. No puede eliminar la anterior.',
  },
  { id: 'denominations', label: 'Denominaciones', owner: 'cashier', selectable: false },
  { id: 'card_evidence', label: 'Fotografías del datáfono', owner: 'cashier', selectable: false },
  { id: 'transfer_evidence', label: 'Comprobantes', owner: 'cashier', selectable: false },
  { id: 'notes', label: 'Notas del reporte', owner: 'cashier', selectable: false, aliases: ['notes_evidence'] },
  { id: 'date', label: 'Fecha', owner: 'admin', selectable: false },
  {
    id: 'sales',
    label: 'Venta del POS',
    owner: 'admin',
    hint: 'Puede corregir el valor de la venta del sistema o del POS.',
  },
  { id: 'sales_categories', label: 'Clasificación de movimientos', owner: 'admin', selectable: false },
  { id: 'voids', label: 'Anulaciones', owner: 'admin', selectable: false },
  { id: 'discounts', label: 'Descuentos', owner: 'admin', selectable: false },
  { id: 'tips', label: 'Propinas', owner: 'admin', selectable: false },
  { id: 'admin_movements', label: 'Movimientos administrativos', owner: 'admin', selectable: false },
  { id: 'review_notes', label: 'Información agregada durante la revisión', owner: 'admin', selectable: false },
  {
    id: 'sales_evidence',
    label: 'Evidencia de venta del sistema',
    owner: 'admin',
    hint: 'Puede subir un soporte nuevo. El archivo anterior se conserva en el historial del cuadre.',
  },
];

export function selectableCorrectionFields(owner?: CorrectionOwner): CorrectionFieldDef[] {
  return CORRECTION_FIELDS.filter((field) => field.selectable !== false && (!owner || field.owner === owner));
}

export function splitCorrectionFields(fieldIds: string[]): { cashier: string[]; admin: string[] } {
  const cashier: string[] = [];
  const admin: string[] = [];
  for (const id of fieldIds) {
    const def = CORRECTION_FIELDS.find((field) => field.id === id);
    if (!def) continue;
    if (def.owner === 'cashier') cashier.push(id);
    else admin.push(id);
  }
  return { cashier, admin };
}

export function suggestOwner(fieldIds: string[]): CorrectionOwner | 'mixed' | null {
  const { cashier, admin } = splitCorrectionFields(fieldIds);
  if (cashier.length && admin.length) return 'mixed';
  if (cashier.length) return 'cashier';
  if (admin.length) return 'admin';
  return null;
}

export function correctionIncludes(requested: string[], group: string): boolean {
  if (requested.includes(group)) return true;
  const def = CORRECTION_FIELDS.find((field) => field.id === group);
  if (def?.aliases?.some((alias) => requested.includes(alias))) return true;
  return CORRECTION_FIELDS.some((field) => field.aliases?.includes(group) && requested.includes(field.id));
}

export function fieldLabel(id: string): string {
  return CORRECTION_FIELDS.find((field) => field.id === id)?.label ?? id;
}

const MONEY_FIELDS = new Set([
  'cash',
  'card',
  'transfer',
  'expenses',
  'sales',
  'declared',
  'opening',
  'discount_cents',
]);

export function correctionOriginLabel(origin: string): string {
  if (origin === 'treasury') return 'Tesorería';
  if (origin === 'admin') return 'Administrador de sede';
  return origin;
}

export function correctionAssigneeLabel(type: string): string {
  if (type === 'cashier') return 'cajero';
  if (type === 'admin') return 'administrador de sede';
  return type;
}

export const CORRECTION_PENDING = 'Pendiente';
export const CORRECTION_RESOLVED = 'Resuelta';
export const CORRECTION_EVIDENCE_FIELDS = [
  'card_evidence',
  'transfer_evidence',
  'pos_evidence',
  'sales_evidence',
  'evidence',
];

export function isCorrectionResolved(status: string): boolean {
  return status === CORRECTION_RESOLVED || status === 'Cancelada';
}

export function isCorrectionAnswered(row: { status: string; responded_at?: string | null; response_comment?: string | null }): boolean {
  return Boolean(row.responded_at) || row.status === 'Respondida' || isCorrectionResolved(row.status);
}

export function correctionViewStatus(status: string): typeof CORRECTION_PENDING | typeof CORRECTION_RESOLVED {
  return isCorrectionResolved(status) ? CORRECTION_RESOLVED : CORRECTION_PENDING;
}

export function correctionRoleLabel(roleOrType: string): string {
  if (roleOrType === 'cashier' || roleOrType === 'cajero') return 'Cajero';
  if (roleOrType === 'admin' || roleOrType === 'administrador') return 'Administrador';
  if (roleOrType === 'treasury' || roleOrType === 'tesoreria') return 'Tesorería';
  if (roleOrType === 'superadmin') return 'Administrador';
  return roleOrType;
}

export function correctionHasEvidenceFields(fields: string[]): boolean {
  return fields.some((field) => CORRECTION_EVIDENCE_FIELDS.includes(field) || /evidence/.test(field));
}

export function correctionRouteLabel(
  origin: string,
  assigneeType: string,
  names?: { from?: string | null; to?: string | null },
): string {
  const from = names?.from?.trim() || correctionOriginLabel(origin);
  const to = names?.to?.trim() || correctionAssigneeLabel(assigneeType);
  return `${from} a ${to}`;
}

export function formatDenominations(value: unknown): string {
  let parsed = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      return value || 'Sin conteo';
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 'Sin conteo';
  const counts = parsed as Record<string, unknown>;
  const parts = DENOMINATIONS.flatMap((denom) => {
    const count = Number(counts[String(denom)] || 0);
    if (!count) return [];
    const kind = denom >= 2000 ? (count === 1 ? 'billete' : 'billetes') : (count === 1 ? 'moneda' : 'monedas');
    return [`${count} ${kind} de ${formatCOP(denom * 100)}`];
  });
  return parts.length ? parts.join(' · ') : 'Sin conteo';
}

export function formatCorrectionRaw(field: string, value: unknown): string {
  if (field === 'denominations') return formatDenominations(value);
  if (Array.isArray(value)) {
    const count = value.filter(Boolean).length;
    return count ? `${count} archivo${count === 1 ? '' : 's'}` : 'Sin evidencia';
  }
  if (typeof value === 'string' && /evidence/.test(field) && value && !value.startsWith('[') && !value.startsWith('{')) {
    return '1 archivo';
  }
  return formatCorrectionValue(field, JSON.stringify(value ?? null));
}

export function currentCorrectionValue(cash: {
  cash: number;
  card: number;
  transfer: number;
  expenses: number;
  sales: number | null;
  notes?: string | null;
  notes_evidence?: string[] | null;
  review_notes?: string | null;
  denominations?: Record<string, number> | null;
  card_evidence?: string[] | null;
  transfer_evidence?: string[] | null;
  pos_evidence?: string | null;
  pos_evidence_extra?: string[];
  sales_evidence?: string | null;
}, field: string): unknown {
  if (field === 'cash') return cash.cash;
  if (field === 'card') return cash.card;
  if (field === 'transfer') return cash.transfer;
  if (field === 'expenses') return cash.expenses;
  if (field === 'sales') return cash.sales;
  if (field === 'notes') return cash.notes ?? '';
  if (field === 'notes_evidence') return cash.notes_evidence || [];
  if (field === 'review_notes') return cash.review_notes ?? '';
  if (field === 'denominations') return cash.denominations;
  if (field === 'card_evidence') return cash.card_evidence || [];
  if (field === 'transfer_evidence') return cash.transfer_evidence || [];
  if (field === 'pos_evidence') return [cash.pos_evidence, ...(cash.pos_evidence_extra || [])].filter(Boolean);
  if (field === 'sales_evidence') return cash.sales_evidence;
  return null;
}

export function correctionDisplayFields(fields: string[], previous: Record<string, unknown> = {}): string[] {
  const ids = [...fields];
  for (const key of Object.keys(previous)) {
    if (!ids.includes(key) && CORRECTION_FIELDS.some((field) => field.id === key)) ids.push(key);
  }
  return ids;
}

export function formatCorrectionValue(field: string, raw: string): string {
  let parsed: unknown = raw;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = raw;
  }
  if (field === 'denominations') return formatDenominations(parsed);
  if (MONEY_FIELDS.has(field)) {
    const cents = typeof parsed === 'number' ? parsed : Number(parsed);
    if (Number.isFinite(cents)) return formatCOP(cents);
  }
  if (parsed == null || parsed === '') return '—';
  if (typeof parsed === 'string') return parsed;
  if (typeof parsed === 'number' && Number.isFinite(parsed)) return String(parsed);
  try {
    return JSON.stringify(parsed);
  } catch {
    return String(parsed);
  }
}
