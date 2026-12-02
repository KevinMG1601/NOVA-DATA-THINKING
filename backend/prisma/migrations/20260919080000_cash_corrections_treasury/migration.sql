-- Rediseño de cuadres: versiones, creador, solicitudes de corrección,
-- correcciones de administrador, revisión de transferencias y auditoría extendida.
-- Reversible. Compatible con filas existentes.
-- SOLO entorno local de desarrollo.

ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "created_by" TEXT;
ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "created_by_role" TEXT;
ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "creation_reason" TEXT;
ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "original_snapshot" JSONB;
ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "admin_correction_count" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "treasury_sales" JSONB;
ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "treasury_exception_reason" TEXT;
ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "review_return_to" TEXT;
ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "cancelled_at" TEXT;
ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "cancelled_by" TEXT;
ALTER TABLE "cash" ADD COLUMN IF NOT EXISTS "transfer_reviews" JSONB;

UPDATE "cash"
SET
  "created_by" = COALESCE("created_by", "cashier"),
  "created_by_role" = COALESCE("created_by_role", 'cajero'),
  "original_snapshot" = COALESCE("original_snapshot", jsonb_build_object(
    'cash', "cash",
    'card', "card",
    'transfer', "transfer",
    'expenses', "expenses",
    'declared', "declared",
    'denominations', "denominations",
    'notes', "notes",
    'evidence', "evidence",
    'card_evidence', "card_evidence",
    'pos_evidence', "pos_evidence",
    'transfer_evidence', "transfer_evidence"
  ))
WHERE "created_by" IS NULL OR "original_snapshot" IS NULL;

ALTER TABLE "cash"
  ADD CONSTRAINT "cash_created_by_fkey"
  FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "cash"
  ADD CONSTRAINT "cash_cancelled_by_fkey"
  FOREIGN KEY ("cancelled_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS "cash_status_idx" ON "cash"("status");
CREATE INDEX IF NOT EXISTS "cash_created_by_idx" ON "cash"("created_by");

CREATE TABLE "correction_requests" (
    "id" TEXT NOT NULL,
    "cash_id" TEXT NOT NULL,
    "cash_version" INTEGER NOT NULL,
    "round_id" TEXT NOT NULL,
    "requester_id" TEXT NOT NULL,
    "requester_role" TEXT NOT NULL,
    "assignee_id" TEXT NOT NULL,
    "assignee_type" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "fields" JSONB NOT NULL,
    "previous_values" JSONB NOT NULL,
    "evidence" JSONB,
    "status" TEXT NOT NULL,
    "created_at" TEXT NOT NULL,
    "due_at" TEXT,
    "read_at" TEXT,
    "responded_at" TEXT,
    "resolved_at" TEXT,
    "response_comment" TEXT,

    CONSTRAINT "correction_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "correction_requests_cash_id_idx" ON "correction_requests"("cash_id");
CREATE INDEX "correction_requests_assignee_id_status_idx" ON "correction_requests"("assignee_id", "status");

ALTER TABLE "correction_requests"
  ADD CONSTRAINT "correction_requests_cash_id_fkey"
  FOREIGN KEY ("cash_id") REFERENCES "cash"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "correction_requests"
  ADD CONSTRAINT "correction_requests_requester_id_fkey"
  FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "correction_requests"
  ADD CONSTRAINT "correction_requests_assignee_id_fkey"
  FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "cash_field_corrections" (
    "id" TEXT NOT NULL,
    "cash_id" TEXT NOT NULL,
    "cash_version" INTEGER NOT NULL,
    "field" TEXT NOT NULL,
    "original_value" TEXT NOT NULL,
    "corrected_value" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "actor_role" TEXT NOT NULL,
    "at" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "previous_evidence" JSONB,
    "new_evidence" JSONB,

    CONSTRAINT "cash_field_corrections_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cash_field_corrections_cash_id_idx" ON "cash_field_corrections"("cash_id");

ALTER TABLE "cash_field_corrections"
  ADD CONSTRAINT "cash_field_corrections_cash_id_fkey"
  FOREIGN KEY ("cash_id") REFERENCES "cash"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cash_field_corrections"
  ADD CONSTRAINT "cash_field_corrections_actor_id_fkey"
  FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "evidence" ADD COLUMN IF NOT EXISTS "variant" TEXT NOT NULL DEFAULT 'full';
ALTER TABLE "evidence" ADD COLUMN IF NOT EXISTS "parent_id" TEXT;
ALTER TABLE "evidence" ADD COLUMN IF NOT EXISTS "width" INTEGER;
ALTER TABLE "evidence" ADD COLUMN IF NOT EXISTS "height" INTEGER;
ALTER TABLE "evidence" ADD COLUMN IF NOT EXISTS "byte_size" INTEGER;
ALTER TABLE "evidence" ADD COLUMN IF NOT EXISTS "sha256" TEXT;

CREATE INDEX IF NOT EXISTS "evidence_parent_id_idx" ON "evidence"("parent_id");
CREATE INDEX IF NOT EXISTS "evidence_owner_sha256_idx" ON "evidence"("owner", "sha256");

ALTER TABLE "audit" ADD COLUMN IF NOT EXISTS "actor_role" TEXT;
ALTER TABLE "audit" ADD COLUMN IF NOT EXISTS "field" TEXT;
ALTER TABLE "audit" ADD COLUMN IF NOT EXISTS "previous_value" TEXT;
ALTER TABLE "audit" ADD COLUMN IF NOT EXISTS "new_value" TEXT;
ALTER TABLE "audit" ADD COLUMN IF NOT EXISTS "reason" TEXT;
ALTER TABLE "audit" ADD COLUMN IF NOT EXISTS "previous_status" TEXT;
ALTER TABLE "audit" ADD COLUMN IF NOT EXISTS "new_status" TEXT;

CREATE INDEX IF NOT EXISTS "audit_action_id_idx" ON "audit"("action", "id" DESC);
CREATE INDEX IF NOT EXISTS "audit_record_id_idx" ON "audit"("record_id");
