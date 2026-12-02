import { formatTime } from '@/utils/dates';

export type ReportTab = 'gastos' | 'conciliacion';

export interface SavedReportRow {
  id: string;
  kind: string;
  title: string;
  from_date: string;
  to_date: string;
  branch?: string;
  shift?: string;
  created_at: string;
}

const KIND_BY_TAB: Record<ReportTab, string> = {
  gastos: 'expenses',
  conciliacion: 'epico_conciliation',
};

const TAB_LABEL: Record<ReportTab, string> = {
  gastos: 'Gastos del día',
  conciliacion: 'Conciliación Epico',
};

const CHECKLIST: Record<ReportTab, string[]> = {
  gastos: [
    'Total del día',
    'Una página por gasto',
    'Foto de cada comprobante',
  ],
  conciliacion: [
    'Todos los días del período, por sede',
    'Venta del sistema (cuadres confirmados) vs Epico',
    'Diferencia total y por efectivo, datáfono y transferencia',
    'Aviso en días sin cuadres confirmados',
  ],
};

const VALID_TABS: ReportTab[] = ['gastos', 'conciliacion'];

export function screenReportTab(requested: string | null): ReportTab {
  if (requested && (VALID_TABS as string[]).includes(requested)) return requested as ReportTab;
  return 'gastos';
}

export function reportKind(tab: ReportTab): string {
  return KIND_BY_TAB[tab];
}

export function reportTabLabel(tab: ReportTab): string {
  return TAB_LABEL[tab];
}

export function reportChecklist(tab: ReportTab): string[] {
  return CHECKLIST[tab];
}

export function reportsThisMonth(files: Array<{ created_at: string }>, today: string): number {
  const month = today.slice(0, 7);
  return files.filter((file) => {
    const day = new Date(file.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    return day.startsWith(month);
  }).length;
}

export function latestReport(files: Array<{ created_at: string }>): { created_at: string } | null {
  return files.reduce<{ created_at: string } | null>((latest, file) => {
    if (!latest || file.created_at > latest.created_at) return file;
    return latest;
  }, null);
}

export function lastReportWhen(iso: string, today: string): string {
  const day = new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  const time = formatTime(iso);
  return day === today ? `hoy ${time}` : `${day} ${time}`;
}

export function reportTitle(file: SavedReportRow): string {
  const name = file.kind === 'expenses'
    ? 'Gastos'
    : file.kind === 'epico_conciliation'
      ? 'Conciliación Epico'
      : file.kind === 'cashiers'
        ? 'Quincena'
        : 'Ventas';
  if ((file.kind === 'cashiers' || file.kind === 'epico_conciliation') && file.to_date && file.to_date !== file.from_date) {
    return `${name} · ${file.from_date} – ${file.to_date}`;
  }
  return `${name} · ${file.from_date}`;
}

export function reportChips(file: SavedReportRow, branchName: (id: string) => string): string[] {
  const chips = [
    file.kind === 'expenses'
      ? 'Gastos'
      : file.kind === 'epico_conciliation'
        ? 'Conciliación'
        : file.kind === 'cashiers'
          ? 'Quincena'
          : 'Ventas',
  ];
  chips.push(file.branch ? branchName(file.branch) : 'Todas las sedes');
  if (file.kind === 'sales') chips.push(file.shift || 'Día completo');
  return chips;
}

export function filterSavedReports(files: SavedReportRow[], query: string, branchName: (id: string) => string): SavedReportRow[] {
  const needle = query.trim().toLocaleLowerCase('es');
  if (!needle) return files;
  return files.filter((file) => {
    const haystack = [
      file.title,
      reportTitle(file),
      file.from_date,
      file.to_date,
      file.shift || 'Día completo',
      file.branch ? branchName(file.branch) : 'Todas las sedes',
      ...reportChips(file, branchName),
    ].join(' ').toLocaleLowerCase('es');
    return haystack.includes(needle);
  });
}
