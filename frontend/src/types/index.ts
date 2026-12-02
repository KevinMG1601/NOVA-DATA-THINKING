export type Role =
  | 'cajero'
  | 'administrador'
  | 'jefe'
  | 'tesoreria'
  | 'ingeniera'
  | 'gerencia'
  | 'superadmin';

export type Shift = 'Mañana' | 'Noche' | 'Todo el día';
export type ExpenseShift = 'Mañana' | 'Noche';

export interface UserProfile {
  id: string;
  name: string;
  email?: string;
  role: Role;
  branches: string[];
  active: boolean;
  created?: boolean;
  linked_existing?: boolean;
}

export interface Branch {
  id: string;
  name: string;
}

export interface SessionInfo {
  active: boolean;
}

export interface MeResponse {
  user: UserProfile;
  branches: Branch[];
  role: Role;
  session: SessionInfo;
}

export interface CashClosing {
  id: string;
  branch: string;
  date: string;
  shift: Shift;
  cashier: string;
  cashier_name?: string | null;
  reviewer_name?: string | null;
  confirmer_name?: string | null;
  opening: number;
  cash: number;
  card: number;
  transfer: number;
  expenses: number;
  declared: number;
  sales: number | null;
  difference: number | null;
  calculated_difference: number | null;
  status: string;
  notes: string;
  notes_evidence?: string[] | null;
  evidence: string | null;
  card_evidence: string[] | null;
  pos_evidence?: string | null;
  pos_evidence_extra?: string[];
  denominations: Record<string, number> | null;
  transfer_evidence: string[] | null;
  expense_ids: string[] | null;
  sales_mode?: 'total' | 'categories' | null;
  sales_categories?: SalesCategory[] | null;
  review_notes?: string | null;
  sales_evidence?: string | null;
  reviewer?: string | null;
  reviewed_at?: string | null;
  treasury_notes?: string | null;
  discount_cents?: number | null;
  discount_evidence?: string | null;
  confirmed_by?: string | null;
  confirmed_at?: string | null;
  correction_reason?: string | null;
  created_at: string;
  version: number;
  created_by?: string | null;
  created_by_role?: string | null;
  creation_reason?: string | null;
  original_snapshot?: Record<string, unknown> | null;
  admin_correction_count?: number;
  treasury_sales?: SalesCategory[] | null;
  treasury_exception_reason?: string | null;
  review_return_to?: string | null;
  cancelled_at?: string | null;
  cancelled_by?: string | null;
  created_by_admin?: boolean;
  transfer_reviews?: TransferReview[] | null;
  devoluciones?: Devolucion[] | null;
  closing_kind?: 'legacy' | 'day';
  day_closed_at?: string | null;
  segments?: CashDaySegment[];
  corrections?: CorrectionRequest[];
  field_corrections?: FieldCorrection[];
}

export interface Devolucion {
  id: string;
  /** Monto en centavos. */
  amount: number;
  reason: string;
  /** Decisión de tesorería: true afecta, false no afecta, null pendiente. */
  affects: boolean | null;
}

export interface CashDaySegment {
  id: string;
  kind: 'arqueo' | 'cierre';
  sequence: number;
  time_label: string;
  declared_time?: string | null;
  cashier?: string | null;
  cash: number;
  card: number;
  transfer: number;
  expenses: number;
  declared: number;
  sales: number | null;
  difference?: number | null;
  notes?: string;
  denominations?: Record<string, number> | null;
  evidence?: string | null;
  card_evidence?: string[] | null;
  pos_evidence?: string | null;
  transfer_evidence?: string[] | null;
  transfer_reviews?: TransferReview[] | null;
  notes_evidence?: string[] | null;
  expense_ids?: string[] | null;
  review_notes?: string;
  sales_evidence?: string | null;
  created_at?: string;
  status: string;
}

export interface CashClosingEvidence {
  id: string;
  label: string;
  mime?: string;
  at?: string;
  uploadedBy?: string;
  tone?: 'ok' | 'danger' | 'pending' | 'warn';
  badge?: string;
  kind?: 'transfer';
}

export interface TransferReview {
  evidenceId: string;
  amountCents?: number | null;
  declaredCents?: number | null;
  label?: string | null;
  reference?: string | null;
  date?: string | null;
  status: string;
  comment?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  previousStatus?: string | null;
  bankReference?: string | null;
  chargeTo?: 'cashier' | 'company' | 'duplicate' | null;
}

export interface CorrectionRequest {
  id: string;
  cash_id: string;
  cash_version: number;
  round_id: string;
  requester_id: string;
  requester_role: string;
  assignee_id: string;
  assignee_type: 'cashier' | 'admin' | string;
  origin: 'admin' | 'treasury' | string;
  reason: string;
  explanation: string;
  fields: string[];
  previous_values: Record<string, unknown>;
  evidence: string[];
  status: string;
  created_at: string;
  due_at: string | null;
  read_at: string | null;
  responded_at: string | null;
  resolved_at: string | null;
  response_comment: string | null;
  segment_id?: string | null;
}

export interface FieldCorrection {
  id: string;
  cash_id: string;
  cash_version: number;
  field: string;
  original_value: string;
  corrected_value: string;
  actor_id: string;
  actor_role: string;
  at: string;
  reason: string;
  previous_evidence: string[];
  new_evidence: string[];
  segment_id?: string | null;
}

export interface SalesCategory {
  name: string;
  cents: number;
}

export interface CategoryComparison {
  name: string;
  reported_cents: number;
  treasury_cents: number;
  diff_cents: number;
}

export interface CashierDaySummary {
  cashier: string;
  shifts: string[];
  declared_cents: number;
  sales_cents: number;
  difference_cents: number;
}

export interface DayReport {
  id: string;
  branch: string;
  date: string;
  status: string;
  notes: string;
  treasury_categories: SalesCategory[];
  treasury_total_cents: number;
  declared_cents: number;
  sales_cents: number;
  cash_shortage_cents: number;
  category_comparisons: CategoryComparison[];
  general_diff_cents: number;
  cashier_methods: SalesCategory[];
  cashier_summaries: CashierDaySummary[];
  cashier_net_cents: number;
  methods_match?: boolean;
  created_by: string;
  created_at: string;
  balanced: boolean;
}

export interface DayReportPreview {
  eligible: boolean;
  reason: string;
  branch: string;
  date: string;
  cash: CashClosing[];
  declared_cents: number;
  sales_cents: number;
  cash_shortage_cents: number;
  cashier_methods: SalesCategory[];
  cashier_summaries: CashierDaySummary[];
  cashier_net_cents: number;
  existing: DayReport | null;
}

export const POS_METHODS = ['Efectivo', 'Datáfono', 'Transferencia'] as const;
export const DAY_METHODS = [...POS_METHODS, 'Gastos'] as const;

export interface SalesReport {
  mode: 'total' | 'categories';
  totalCents: number;
  categories: SalesCategory[];
  notes: string;
  evidence?: string | null;
}

export interface TreasuryReview {
  differenceAction: 'confirm' | 'correct';
  calculatedDifference: number;
  finalDifference: number;
  correctionReason?: string | null;
  notes: string;
  discountCents: number;
  evidence?: string | null;
  actorId: string;
  at: string;
}

export interface Expense {
  id: string;
  branch: string;
  cashier: string;
  date: string;
  shift: Shift;
  amount_cents: number;
  reason: string;
  merchant: string;
  evidence: string;
  cash_id: string | null;
  created_at: string;
  locked?: boolean;
}

export interface LowReport {
  id: string;
  branch: string;
  date: string;
  product: string;
  product_name: string;
  unit: 'kg' | 'unidad';
  quantity: string;
  price_cents: number;
  total_cents: number;
  responsibles: string[];
  reason: string;
  evidence: string;
  status: string;
  payroll_status: string;
  created_by: string;
  created_at: string;
  review_notes?: string | null;
  reviewer?: string | null;
  reviewed_at?: string | null;
  allocations?: Allocation[] | null;
  authorization_reference?: string | null;
  authorization_evidence?: string | null;
  authorized_by?: string | null;
  authorized_at?: string | null;
}

export interface Allocation {
  employee: string;
  cents: number;
}

export interface Product {
  id: string;
  name: string;
  unit: 'kg' | 'unidad';
  price_cents: number;
  price_unit_cents: number | null;
  price_kg_cents: number | null;
  active: boolean;
}

export interface Employee {
  id: string;
  name: string;
  branch: string;
  job: string;
  zone: 'Cocina' | 'Servicio';
  document: string;
  siigo_contract: string;
  active: boolean;
}

export interface EmployeeImportResult {
  created: number;
  updated: number;
  errors: Array<{ line: number; message: string }>;
}

export type ProductImportResult = EmployeeImportResult;

export interface NotificationItem {
  id: number;
  kind: 'cash' | 'losses' | 'expenses';
  record_id: string;
  branch: string;
  date: string;
  at: string;
  title: string;
  message: string;
  read: boolean;
}

export interface AuditEvent {
  id: number;
  actor: string;
  action: string;
  record_id: string;
  at: string;
  before_json: string | null;
  after_json: string | null;
}

export interface PushPreferences {
  cash: boolean;
  losses: boolean;
  expenses: boolean;
  available: Array<'cash' | 'losses' | 'expenses'>;
}

export interface AppConfig {
  demo: boolean;
  firebase: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    messagingSenderId?: string;
    appId?: string;
    vapidKey?: string;
  };
  profiles?: Array<{ id: string; name: string; role: Role }>;
}

export interface NamedItem {
  id: string;
  name: string;
}

export const CASH_DRAFT = 'Borrador';
export const CASH_CREATED = 'Creado por cajero';
export const CASH_CASHIER_CORRECTION = 'Corrección solicitada al cajero';
export const CASH_ADMIN_CORRECTION = 'Corrección solicitada al administrador';
export const CASH_CORRECTIONS_PENDING = 'Correcciones solicitadas';
export const CASH_RESUBMITTED = 'Corregido y reenviado';
export const CASH_REVIEWED = 'Revisado por administrador';
export const CASH_CONFIRMED = 'Revisado y confirmado por tesorería';
export const CASH_CANCELLED = 'Cancelado';
export const DAY_CONFIRMED = 'Confirmado';
export const ALL_DAY_SHIFT = 'Todo el día' as const;

export const SHIFTS: Shift[] = ['Mañana', 'Noche', ALL_DAY_SHIFT];
export const EXPENSE_SHIFTS: ExpenseShift[] = ['Mañana', 'Noche'];
export const BILL_DENOMS = [100000, 50000, 20000, 10000, 5000, 2000] as const;
export const COIN_DENOMS = [1000, 500, 200, 100, 50] as const;
export const DENOMINATIONS = [...BILL_DENOMS, ...COIN_DENOMS] as const;
export const MAX_EVIDENCE_MB = 8;
export const MAX_EVIDENCE_BYTES = MAX_EVIDENCE_MB * 1024 * 1024;
export const DEFAULT_CASH_PHOTO_LIMITS = {
  transfer: 150,
  card: 4,
  notes: 4,
} as const;

export const CASH_PHOTO_LIMIT_CEILING = {
  transfer: 500,
  card: 20,
  notes: 20,
} as const;

export type CashPhotoLimits = {
  transfer: number;
  card: number;
  notes: number;
};

export const MAX_TRANSFER_PHOTOS = DEFAULT_CASH_PHOTO_LIMITS.transfer;
export const MAX_NOTES_EVIDENCE = DEFAULT_CASH_PHOTO_LIMITS.notes;
export const MAX_CARD_PHOTOS = DEFAULT_CASH_PHOTO_LIMITS.card;
