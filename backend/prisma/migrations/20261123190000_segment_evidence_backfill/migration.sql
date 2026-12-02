-- Los arqueos creados antes de guardar sus propias fotos dejaron las listas en NULL.
-- El primer arqueo de cada día hereda las del cuadre; los demás quedan vacíos.
UPDATE "cash_segments" AS s
SET
  "evidence" = COALESCE(s."evidence", c."evidence"),
  "card_evidence" = COALESCE(s."card_evidence", c."card_evidence", '[]'::jsonb),
  "pos_evidence" = COALESCE(s."pos_evidence", c."pos_evidence"),
  "transfer_evidence" = COALESCE(s."transfer_evidence", c."transfer_evidence", '[]'::jsonb),
  "transfer_reviews" = COALESCE(s."transfer_reviews", c."transfer_reviews", '[]'::jsonb),
  "notes_evidence" = COALESCE(s."notes_evidence", c."notes_evidence", '[]'::jsonb),
  "expense_ids" = COALESCE(s."expense_ids", c."expense_ids", '[]'::jsonb)
FROM "cash" AS c
WHERE c."id" = s."cash_id"
  AND s."transfer_evidence" IS NULL
  AND s."id" = (
    SELECT first."id" FROM "cash_segments" AS first
    WHERE first."cash_id" = s."cash_id"
    ORDER BY first."sequence", first."created_at"
    LIMIT 1
  );

UPDATE "cash_segments"
SET
  "card_evidence" = COALESCE("card_evidence", '[]'::jsonb),
  "transfer_evidence" = COALESCE("transfer_evidence", '[]'::jsonb),
  "transfer_reviews" = COALESCE("transfer_reviews", '[]'::jsonb),
  "notes_evidence" = COALESCE("notes_evidence", '[]'::jsonb),
  "expense_ids" = COALESCE("expense_ids", '[]'::jsonb)
WHERE "transfer_evidence" IS NULL;
