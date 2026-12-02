ALTER TABLE "users" ADD COLUMN "email" TEXT NOT NULL DEFAULT '';

ALTER TABLE "employees" ADD COLUMN "document" TEXT NOT NULL DEFAULT '';
ALTER TABLE "employees" ADD COLUMN "siigo_contract" TEXT NOT NULL DEFAULT '';
ALTER TABLE "employees" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX "employees_document_idx" ON "employees"("document");
