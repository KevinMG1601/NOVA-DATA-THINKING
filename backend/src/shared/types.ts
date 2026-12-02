export const ROLES = [
  'cajero',
  'administrador',
  'jefe',
  'tesoreria',
  'ingeniera',
  'gerencia',
  'superadmin',
] as const;

export type Role = (typeof ROLES)[number];

export const CASH_READ: readonly Role[] = ['cajero', 'administrador', 'tesoreria', 'gerencia', 'superadmin'];
export const LOSS_READ: readonly Role[] = ['administrador', 'jefe', 'ingeniera', 'gerencia', 'superadmin'];
export const ALL_DAY_SHIFT = 'Todo el día' as const;
export const SHIFTS = ['Mañana', 'Noche', ALL_DAY_SHIFT] as const;
export const EXPENSE_SHIFTS = ['Mañana', 'Noche'] as const;
export type Shift = (typeof SHIFTS)[number];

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

export const CASH_STATUSES = [
  CASH_DRAFT,
  CASH_CREATED,
  CASH_CASHIER_CORRECTION,
  CASH_ADMIN_CORRECTION,
  CASH_CORRECTIONS_PENDING,
  CASH_RESUBMITTED,
  CASH_REVIEWED,
  CASH_CONFIRMED,
  CASH_CANCELLED,
] as const;

export const CORRECTION_OPEN = ['Abierta', 'Leída'] as const;
export const CORRECTION_BLOCKING = ['Abierta', 'Leída', 'Respondida'] as const;
export const CORRECTION_STATUSES = ['Abierta', 'Leída', 'Respondida', 'Resuelta', 'Cancelada'] as const;
export type CorrectionStatus = (typeof CORRECTION_STATUSES)[number];

export const TRANSFER_PENDING = 'Pendiente';
export const TRANSFER_CONFIRMED = 'Confirmada en banco';
export const TRANSFER_NOT_FOUND = 'No encontrada';
export const TRANSFER_REJECTED = 'Rechazada';
export const TRANSFER_CLARIFICATION = 'Requiere aclaración';
export const TRANSFER_STATUSES = [
  TRANSFER_PENDING,
  TRANSFER_CONFIRMED,
  TRANSFER_NOT_FOUND,
  TRANSFER_REJECTED,
  TRANSFER_CLARIFICATION,
] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

export const ADMIN_REVIEW_STATUSES = [CASH_CREATED, CASH_RESUBMITTED, CASH_ADMIN_CORRECTION, CASH_CORRECTIONS_PENDING] as const;
export const TREASURY_REVIEW_STATUSES = [CASH_REVIEWED, CASH_RESUBMITTED] as const;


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

export const DENOMINATIONS = [
  '100000',
  '50000',
  '20000',
  '10000',
  '5000',
  '2000',
  '1000',
  '500',
  '200',
  '100',
  '50',
] as const;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  branches: string[];
  active: boolean;
}
