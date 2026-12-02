-- Cuadre del día: los históricos siguen en closing_kind = legacy.
ALTER TABLE "cash" ADD COLUMN "closing_kind" TEXT NOT NULL DEFAULT 'legacy';

CREATE TABLE "cash_segments" (
    "id" TEXT NOT NULL,
    "cash_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "time_label" TEXT NOT NULL,
    "cash" BIGINT NOT NULL,
    "card" BIGINT NOT NULL,
    "transfer" BIGINT NOT NULL,
    "expenses" BIGINT NOT NULL,
    "declared" BIGINT NOT NULL,
    "sales" BIGINT,
    "difference" BIGINT,
    "notes" TEXT,
    "denominations" JSONB,
    "status" TEXT NOT NULL,
    "created_at" TEXT NOT NULL,

    CONSTRAINT "cash_segments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cash_segments_cash_id_kind_sequence_key" ON "cash_segments"("cash_id", "kind", "sequence");
CREATE INDEX "cash_segments_cash_id_idx" ON "cash_segments"("cash_id");

ALTER TABLE "cash_segments" ADD CONSTRAINT "cash_segments_cash_id_fkey" FOREIGN KEY ("cash_id") REFERENCES "cash"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Un solo día por cajero, sede y fecha. No incluye los cuadres legacy.
CREATE UNIQUE INDEX "cash_one_day_per_cashier" ON "cash"("branch", "date", "cashier") WHERE "closing_kind" = 'day';
