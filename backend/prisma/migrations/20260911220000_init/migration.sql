CREATE TABLE "branches" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "branches" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "employees" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "job" TEXT NOT NULL DEFAULT 'Sin asignar',
    "zone" TEXT NOT NULL DEFAULT 'Servicio',
    CONSTRAINT "employees_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "employees_branch_fkey" FOREIGN KEY ("branch") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "price_cents" BIGINT NOT NULL,
    "price_unit_cents" BIGINT,
    "price_kg_cents" BIGINT,
    "active" BOOLEAN NOT NULL,
    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cash" (
    "id" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "shift" TEXT NOT NULL,
    "cashier" TEXT NOT NULL,
    "opening" BIGINT NOT NULL,
    "cash" BIGINT NOT NULL,
    "card" BIGINT NOT NULL,
    "transfer" BIGINT NOT NULL,
    "expenses" BIGINT NOT NULL,
    "declared" BIGINT NOT NULL,
    "sales" BIGINT,
    "difference" BIGINT,
    "status" TEXT NOT NULL,
    "notes" TEXT,
    "evidence" TEXT,
    "created_at" TEXT NOT NULL,
    "review_notes" TEXT,
    "sales_evidence" TEXT,
    "reviewer" TEXT,
    "reviewed_at" TEXT,
    "denominations" JSONB,
    "transfer_evidence" JSONB,
    "expense_ids" JSONB,
    "sales_mode" TEXT,
    "sales_categories" JSONB,
    "confirmed_by" TEXT,
    "confirmed_at" TEXT,
    "treasury_notes" TEXT,
    "discount_cents" BIGINT,
    "discount_evidence" TEXT,
    "calculated_difference" BIGINT,
    "correction_reason" TEXT,
    CONSTRAINT "cash_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cash_branch_date_shift_cashier_key" UNIQUE ("branch", "date", "shift", "cashier"),
    CONSTRAINT "cash_branch_fkey" FOREIGN KEY ("branch") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cash_cashier_fkey" FOREIGN KEY ("cashier") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cash_reviewer_fkey" FOREIGN KEY ("reviewer") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "cash_confirmed_by_fkey" FOREIGN KEY ("confirmed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "expenses" (
    "id" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "cashier" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "shift" TEXT NOT NULL,
    "amount_cents" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "merchant" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "cash_id" TEXT,
    "created_at" TEXT NOT NULL,
    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "expenses_branch_fkey" FOREIGN KEY ("branch") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "expenses_cashier_fkey" FOREIGN KEY ("cashier") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "expenses_cash_id_fkey" FOREIGN KEY ("cash_id") REFERENCES "cash"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "losses" (
    "id" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "product_name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" TEXT NOT NULL,
    "price_cents" BIGINT NOT NULL,
    "total_cents" BIGINT NOT NULL,
    "responsibles" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "payroll_status" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" TEXT NOT NULL,
    "review_notes" TEXT,
    "reviewer" TEXT,
    "reviewed_at" TEXT,
    "allocations" JSONB,
    "authorization_reference" TEXT,
    "authorization_evidence" TEXT,
    "authorized_by" TEXT,
    "authorized_at" TEXT,
    CONSTRAINT "losses_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "losses_branch_fkey" FOREIGN KEY ("branch") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "losses_product_fkey" FOREIGN KEY ("product") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "losses_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "losses_reviewer_fkey" FOREIGN KEY ("reviewer") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "losses_authorized_by_fkey" FOREIGN KEY ("authorized_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "evidence" (
    "id" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    CONSTRAINT "evidence_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "evidence_owner_fkey" FOREIGN KEY ("owner") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "evidence_branch_fkey" FOREIGN KEY ("branch") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "audit" (
    "id" BIGSERIAL NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "record_id" TEXT NOT NULL,
    "at" TEXT NOT NULL,
    "before_json" TEXT,
    "after_json" TEXT NOT NULL,
    CONSTRAINT "audit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notification_reads" (
    "user_id" TEXT NOT NULL,
    "event_id" BIGINT NOT NULL,
    CONSTRAINT "notification_reads_pkey" PRIMARY KEY ("user_id", "event_id"),
    CONSTRAINT "notification_reads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "cash_branch_date_idx" ON "cash"("branch", "date");
CREATE INDEX "losses_branch_date_idx" ON "losses"("branch", "date");

CREATE OR REPLACE FUNCTION prevent_audit_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Audit is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_immutable
BEFORE UPDATE OR DELETE ON audit
FOR EACH ROW EXECUTE FUNCTION prevent_audit_change();
