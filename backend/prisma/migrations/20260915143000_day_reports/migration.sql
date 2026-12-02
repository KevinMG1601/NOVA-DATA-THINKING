-- CreateTable
CREATE TABLE "day_reports" (
    "id" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "treasury_categories" JSONB NOT NULL,
    "treasury_total_cents" BIGINT NOT NULL,
    "declared_cents" BIGINT NOT NULL,
    "sales_cents" BIGINT NOT NULL,
    "cash_shortage_cents" BIGINT NOT NULL,
    "category_comparisons" JSONB NOT NULL,
    "general_diff_cents" BIGINT NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" TEXT NOT NULL,

    CONSTRAINT "day_reports_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "day_reports_branch_date_key" ON "day_reports"("branch", "date");
CREATE INDEX "day_reports_branch_date_idx" ON "day_reports"("branch", "date");

ALTER TABLE "day_reports" ADD CONSTRAINT "day_reports_branch_fkey" FOREIGN KEY ("branch") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "day_reports" ADD CONSTRAINT "day_reports_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
