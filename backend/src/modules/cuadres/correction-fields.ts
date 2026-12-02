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

export const CORRECTION_FIELD_IDS = CORRECTION_FIELDS.map((field) => field.id);

export function fieldDef(id: string): CorrectionFieldDef | undefined {
  return CORRECTION_FIELDS.find((field) => field.id === id);
}

export function selectableCorrectionFields(owner?: CorrectionOwner): CorrectionFieldDef[] {
  return CORRECTION_FIELDS.filter((field) => field.selectable !== false && (!owner || field.owner === owner));
}

export function splitCorrectionFields(fieldIds: string[]): { cashier: string[]; admin: string[] } {
  const cashier: string[] = [];
  const admin: string[] = [];
  for (const id of fieldIds) {
    const def = fieldDef(id);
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
  const def = fieldDef(group);
  if (def?.aliases?.some((alias) => requested.includes(alias))) return true;
  return CORRECTION_FIELDS.some((field) => field.aliases?.includes(group) && requested.includes(field.id));
}

export function snapshotValues(record: Record<string, unknown>, fieldIds: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const id of fieldIds) {
    out[id] = record[id] ?? null;
    const def = fieldDef(id);
    for (const alias of def?.aliases ?? []) {
      out[alias] = record[alias] ?? null;
    }
  }
  return out;
}

export function appendUniqueIds(previous: string[], incoming: string[]): string[] {
  const next = [...previous];
  for (const id of incoming) {
    if (id && !next.includes(id)) next.push(id);
  }
  return next;
}
