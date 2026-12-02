ALTER TABLE "cash" ADD COLUMN "day_closed_at" TEXT;

-- Días que ya tienen dos arqueos: el segundo fue el cierre.
UPDATE "cash_segments" AS s
SET "kind" = 'cierre'
WHERE s."kind" = 'arqueo'
  AND s."sequence" = 2
  AND NOT EXISTS (
    SELECT 1 FROM "cash_segments" AS other
    WHERE other."cash_id" = s."cash_id" AND other."kind" = 'cierre' AND other."sequence" = 2
  );

-- Días cerrados: con dos arqueos o ya avanzados en el flujo.
UPDATE "cash" AS c
SET "day_closed_at" = COALESCE(
  (SELECT MAX(s."created_at") FROM "cash_segments" AS s WHERE s."cash_id" = c."id"),
  c."created_at"
)
WHERE c."closing_kind" = 'day'
  AND c."day_closed_at" IS NULL
  AND (
    (SELECT COUNT(*) FROM "cash_segments" AS s WHERE s."cash_id" = c."id") >= 2
    OR c."status" NOT IN ('Borrador', 'Creado por cajero')
  );
