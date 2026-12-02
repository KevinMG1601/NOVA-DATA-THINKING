ALTER TABLE "cash_segments" ADD COLUMN "evidence" TEXT;
ALTER TABLE "cash_segments" ADD COLUMN "card_evidence" JSONB;
ALTER TABLE "cash_segments" ADD COLUMN "pos_evidence" TEXT;
ALTER TABLE "cash_segments" ADD COLUMN "transfer_evidence" JSONB;
ALTER TABLE "cash_segments" ADD COLUMN "transfer_reviews" JSONB;
ALTER TABLE "cash_segments" ADD COLUMN "notes_evidence" JSONB;
ALTER TABLE "cash_segments" ADD COLUMN "expense_ids" JSONB;
