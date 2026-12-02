CREATE TABLE "app_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TEXT NOT NULL,
    "updated_by" TEXT,

    CONSTRAINT "app_settings_pkey" PRIMARY KEY ("key")
);

INSERT INTO "app_settings" ("key", "value", "updated_at", "updated_by")
VALUES ('cash_photo_limits', '{"transfer":150,"card":4,"notes":4}'::jsonb, '2026-11-02T00:00:00.000Z', NULL);
